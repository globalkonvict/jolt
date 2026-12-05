// run.ts: what one tab's runs have reported, and the rules for showing it.
//
// Why it exists: results must never be wrong or stale (BUILD_BRIEF section 2,
// rule 5). Every rule about that lives here as pure functions, so tests can
// check them without a window:
// - Each run request gets a token. Events whose token is not the tab's pending
//   or shown run are dropped, and so are events whose run id is not that run's.
// - A new run stays off screen until it finishes, stops, or has run for a
//   moment, then replaces the old one in one swap, so values never flicker.
// - Lines whose value text changed between swaps get a change bar.
// - Edits move results with their lines; results of deleted lines go away.
// Talks to: the generated protocol types; `format` for change detection.
// Used by `controller.ts`, which owns the stores, and by the results UI.
// Over 300 lines on purpose: one state machine, easier to check in one place.

import type { ErrorInfo, Event, Preview, StopReason } from '@jolt/protocol';
import type { Problem, RunStart } from '@jolt/protocol/ipc';
import { formatArgs, formatPreview } from '../results/format';

/** Where a run is in its life. */
export type RunStatus = 'starting' | 'running' | 'finished' | 'stopped';

/** Every value one line reported in one run. */
export interface LineValues {
  /** Values by loop iteration; a settled promise replaces its pending value. */
  values: Preview[];
  /** How many values the line produced in total (more than `values` when capped). */
  total: number;
  /** True for magic-comment lines and logpoints. */
  explicit: boolean;
}

/** One row of the console panel. */
export interface ConsoleEntry {
  /** Unique within the run, for React keys. */
  id: number;
  /** Console method (`log`, `warn`, `table`, …), `stdout`/`stderr`, `error` for exceptions, or `stopped`. */
  method: string;
  /** Original line, when known. */
  line: number | null;
  /** The arguments, for console calls. */
  args: Preview[];
  /** Plain text, for raw output and stop notices. */
  text: string | null;
  /** The exception, for `error` entries. */
  error: ErrorInfo | null;
  /** `console.group` nesting depth when the entry was written. */
  depth: number;
}

/** Everything one run reported. */
export interface RunData {
  /** The request's token, made by the controller before the run id is known. */
  token: number;
  /** The run id from the backend, once the run has started. */
  runId: number | null;
  /** Where the run is in its life. */
  status: RunStatus;
  /** Values per original line. */
  values: Map<number, LineValues>;
  /** The first error per original line. */
  errors: Map<number, ErrorInfo>;
  /** Console rows, oldest first. */
  console: ConsoleEntry[];
  /** Replies to `expand`, by handle. */
  expanded: Map<number, Preview>;
  /** Time the module took, once finished. */
  durationMs: number | null;
  /** Why the run stopped early, if it did. */
  stop: StopReason | null;
  /** Current `console.group` depth. */
  depth: number;
}

/** One tab's runs: the one on screen and the one on its way. */
export interface TabRun {
  /** The run on screen. */
  shown: RunData | null;
  /** A newer run that is not on screen yet. */
  pending: RunData | null;
  /** Syntax errors from the latest attempt. */
  problems: Problem[];
  /** True when the newest run did not start (syntax error or failure), so `shown` is from older code. */
  stale: boolean;
  /** Warnings from the latest transform, such as a `//?` line with nothing to report. */
  warnings: Problem[];
  /** Lines whose value changed at the last swap. */
  changed: Set<number>;
  /** Packages the latest run imports that are not installed (ADR 0020). */
  missing: string[];
}

/** Console rows kept per run; older ones are dropped (the flood limit bounds the rate). */
export const CONSOLE_LIMIT = 10_000;

/** A tab that has not run yet. */
export function emptyTab(): TabRun {
  return {
    shown: null,
    pending: null,
    problems: [],
    warnings: [],
    stale: false,
    changed: new Set(),
    missing: [],
  };
}

/**
 * Records that a run was requested; it becomes the tab's pending run.
 * @param tab the tab's runs
 * @param token the request's token
 */
export function begin(tab: TabRun, token: number): TabRun {
  return { ...tab, pending: newRun(token) };
}

/**
 * Applies the backend's answer to a run request. The run may already be on
 * screen: a fast run's `finished` can arrive before the answer does.
 * @param tab the tab's runs
 * @param token the request's token
 * @param start what the backend said
 */
export function started(tab: TabRun, token: number, start: RunStart): TabRun {
  if (start.status === 'started' && tab.shown?.token === token) {
    const shown = { ...tab.shown, runId: start.runId };
    return { ...tab, shown, warnings: start.warnings, missing: start.missingPackages };
  }
  if (tab.pending?.token !== token) return tab;
  if (start.status === 'syntaxError') {
    return { ...tab, pending: null, problems: start.problems, warnings: [], stale: true };
  }
  return {
    ...tab,
    pending: { ...tab.pending, runId: start.runId },
    warnings: start.warnings,
    missing: start.missingPackages,
  };
}

/**
 * Records that a run request failed before it started (for example, no runtime).
 * @param tab the tab's runs
 * @param token the request's token
 */
export function failed(tab: TabRun, token: number): TabRun {
  return tab.pending?.token === token ? { ...tab, pending: null, stale: true } : tab;
}

/**
 * Records that the code changed with no run on its way (manual mode), so the
 * shown results are from older code until the next run swaps in.
 * @param tab the tab's runs
 */
export function markStale(tab: TabRun): TabRun {
  return tab.shown === null || tab.stale ? tab : { ...tab, stale: true };
}

/**
 * Applies a batch of events from the run with `token`. Stale events are dropped.
 * A pending run that finishes or stops is swapped onto the screen.
 * @param tab the tab's runs
 * @param token the token of the run the events came from
 * @param events the events, in order
 */
export function apply(tab: TabRun, token: number, events: Event[]): TabRun {
  const which =
    tab.pending?.token === token ? 'pending' : tab.shown?.token === token ? 'shown' : null;
  const target = which === null ? null : tab[which];
  if (which === null || target === null) return tab;
  const run = copy(target);
  for (const event of events) {
    if (run.runId !== null && 'runId' in event && event.runId !== run.runId) continue;
    applyOne(run, event);
  }
  const next = { ...tab, [which]: run };
  const settled = run.status === 'finished' || run.status === 'stopped';
  return which === 'pending' && settled ? reveal(next, token) : next;
}

/**
 * Puts the pending run with `token` on screen, replacing the shown one.
 * @param tab the tab's runs
 * @param token the pending run's token
 */
export function reveal(tab: TabRun, token: number): TabRun {
  const run = tab.pending;
  if (run?.token !== token) return tab;
  return {
    ...tab,
    shown: run,
    pending: null,
    problems: [],
    stale: false,
    changed: tab.shown === null ? new Set() : changedLines(tab.shown, run),
  };
}

/**
 * Moves every line number after an edit. `mapLine` returns the line's new
 * number, or null when the line was deleted (its results are then dropped).
 * @param tab the tab's runs
 * @param mapLine old line number to new line number, or null
 */
export function remap(tab: TabRun, mapLine: (line: number) => number | null): TabRun {
  const lines = <T>(map: Map<number, T>) => {
    const out = new Map<number, T>();
    for (const [line, value] of map) {
      const moved = mapLine(line);
      if (moved !== null) out.set(moved, value);
    }
    return out;
  };
  const run = (data: RunData | null) =>
    data === null
      ? null
      : {
          ...data,
          values: lines(data.values),
          errors: lines(data.errors),
          console: data.console.map((e) => (e.line === null ? e : { ...e, line: mapLine(e.line) })),
        };
  const problems = (list: Problem[]) =>
    list.flatMap((p) => {
      const line = mapLine(p.line);
      return line === null ? [] : [{ ...p, line }];
    });
  return {
    shown: run(tab.shown),
    pending: run(tab.pending),
    problems: problems(tab.problems),
    warnings: problems(tab.warnings),
    stale: tab.stale,
    changed: new Set([...tab.changed].flatMap((l) => mapLine(l) ?? [])),
    missing: tab.missing,
  };
}

/**
 * The text a line shows in the results column: its error, or its latest value.
 * @param run the run
 * @param line 1-based line
 */
export function lineText(run: RunData, line: number): string | null {
  const error = run.errors.get(line);
  if (error) return `${error.name}: ${error.message}`;
  const latest = run.values.get(line)?.values.at(-1);
  if (latest !== undefined) return formatPreview(latest);
  const logged = run.console.findLast((e) => e.line === line);
  return logged ? formatArgs(logged.args) : null;
}

/**
 * True while a run is going: requested, or started and not yet finished or stopped.
 * A finished run's runner stays alive for timers and expand (ADR 0013), but that does not count.
 * @param tab the tab's runs
 */
export function isRunning(tab: TabRun): boolean {
  const run = tab.pending ?? tab.shown;
  return run !== null && (run.status === 'starting' || run.status === 'running');
}

function newRun(token: number): RunData {
  return {
    token,
    runId: null,
    status: 'starting',
    values: new Map(),
    errors: new Map(),
    console: [],
    expanded: new Map(),
    durationMs: null,
    stop: null,
    depth: 0,
  };
}

/** A copy whose maps and arrays can be changed without touching the original. */
function copy(run: RunData): RunData {
  return {
    ...run,
    values: new Map(run.values),
    errors: new Map(run.errors),
    console: [...run.console],
    expanded: new Map(run.expanded),
  };
}

function applyOne(run: RunData, event: Event): void {
  switch (event.type) {
    case 'runStarted':
      if (run.status === 'starting') run.status = 'running';
      return;
    case 'value': {
      const old = run.values.get(event.line);
      const values = old ? [...old.values] : [];
      values[event.iteration] = event.value;
      run.values.set(event.line, {
        values,
        total: Math.max(old?.total ?? 0, values.length),
        explicit: event.explicit,
      });
      return;
    }
    case 'console':
      consoleEvent(run, event.method, event.line, event.args);
      return;
    case 'error':
      if (event.error.line !== null && !run.errors.has(event.error.line)) {
        run.errors.set(event.error.line, event.error);
      }
      push(run, { method: 'error', line: event.error.line, error: event.error });
      return;
    case 'expanded':
      run.expanded.set(event.handle, event.value);
      return;
    case 'finished':
      run.status = run.status === 'stopped' ? 'stopped' : 'finished';
      run.durationMs = event.durationMs;
      for (const { line, count } of event.capped) {
        const entry = run.values.get(line);
        if (entry) run.values.set(line, { ...entry, total: count });
      }
      return;
    case 'output':
      push(run, { method: event.stream, text: event.text });
      return;
    case 'stopped':
      run.status = 'stopped';
      run.stop = event.reason;
      push(run, { method: 'stopped' });
      return;
    case 'ready':
      return;
  }
}

function consoleEvent(run: RunData, method: string, line: number | null, args: Preview[]): void {
  if (method === 'groupEnd') {
    run.depth = Math.max(0, run.depth - 1);
    return;
  }
  push(run, { method, line, args });
  if (method === 'group' || method === 'groupCollapsed') run.depth += 1;
}

function push(run: RunData, entry: Partial<ConsoleEntry> & { method: string }): void {
  const id = (run.console.at(-1)?.id ?? 0) + 1;
  run.console.push({
    id,
    line: null,
    args: [],
    text: null,
    error: null,
    depth: run.depth,
    ...entry,
  });
  if (run.console.length > CONSOLE_LIMIT) run.console.splice(0, run.console.length - CONSOLE_LIMIT);
}

/** Lines whose text differs between two runs. A line that newly has a value counts. */
function changedLines(before: RunData, after: RunData): Set<number> {
  const changed = new Set<number>();
  const consoleLines = after.console.flatMap((e) => (e.line === null ? [] : [e.line]));
  for (const line of new Set([...after.values.keys(), ...after.errors.keys(), ...consoleLines])) {
    if (lineText(before, line) !== lineText(after, line)) changed.add(line);
  }
  return changed;
}
