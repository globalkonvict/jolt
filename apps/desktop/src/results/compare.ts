// compare.ts: which lines a tab's runtimes agree on, when it runs on several side by side.
//
// Why it exists: runtime compare (BUILD_BRIEF section 3.3, ADR 0024) must show
// differing results clearly. Lines are compared by what each run reported:
// values by their previews with handles removed (handles differ per run even
// for equal values), errors by name and message, console output by its text.
// A pure function, so the rules are tested without a window.
// Talks to: `rows.ts` (what each column shows), `run.ts` (each runtime's runs).

import type { Preview } from '@jolt/protocol';
import { describeEntry } from '../console/entry';
import type { RunData, TabRun } from '../state/run';
import { type Row, rows } from './rows';

/** One line across the compared runtimes. */
export interface CompareLine {
  /** What each runtime's column shows on this line, in column order; null for nothing. */
  cells: (Row | null)[];
  /** Whether the runtimes reported different things on this line. */
  differs: boolean;
}

/** The comparison of a tab's runs, one per compared runtime. */
export interface Comparison {
  /** Every line any runtime reported something on. */
  lines: Map<number, CompareLine>;
  /** Lines that differ, or null while a runtime is still running (no verdict yet). */
  differing: number | null;
}

/**
 * Compares the runs of one tab on several runtimes, the tab's own first.
 * @param runs each runtime's runs, in column order
 */
export function compareRuns(runs: (TabRun | undefined)[]): Comparison {
  const columns = runs.map(rows);
  const settled = runs.every((run) => run?.shown && !run.pending && isOver(run.shown));
  const signatures = runs.map((run) => (run?.shown ? signaturesOf(run.shown) : new Map()));
  const all = new Set(columns.flatMap((column) => [...column.keys()]));
  const lines = new Map<number, CompareLine>();
  let differing = 0;
  for (const line of all) {
    const own = signatures[0].get(line) ?? null;
    const differs = settled && signatures.some((s) => (s.get(line) ?? null) !== own);
    if (differs) differing++;
    lines.set(line, { cells: columns.map((column) => column.get(line) ?? null), differs });
  }
  return { lines, differing: settled ? differing : null };
}

function isOver(run: RunData): boolean {
  return run.status === 'finished' || run.status === 'stopped';
}

/** What a run reported on each line, as text that is equal exactly when the reports are. */
function signaturesOf(run: RunData): Map<number, string> {
  const out = new Map<number, string>();
  for (const entry of run.console) {
    if (entry.line === null || entry.method.startsWith('group')) continue;
    const previous = out.get(entry.line) ?? '';
    out.set(entry.line, `${previous}console:${describeEntry(entry, run).text}\n`);
  }
  for (const [line, entry] of run.values) {
    const latest = entry.values.at(-1);
    if (latest !== undefined) out.set(line, `value:${withoutHandles(latest)}`);
  }
  for (const [line, error] of run.errors) out.set(line, `error:${error.name}: ${error.message}`);
  return out;
}

// Handles and an error's stack and position differ between runs of the same code.
const RUN_SPECIFIC = new Set(['handle', 'stack', 'line', 'column']);

function withoutHandles(value: Preview): string {
  return JSON.stringify(value, (key, inner: unknown) =>
    RUN_SPECIFIC.has(key) ? undefined : inner,
  );
}
