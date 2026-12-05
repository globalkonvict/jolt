// rows.ts: what the results column shows on each line.
//
// Why it exists: a line can have a value (or several, from a loop), console
// output, a runtime error, a syntax error or a warning. This decides which one
// wins, how it reads, and whether it is current, as a pure function the tests
// can check.
// Talks to: `run.ts` (the tab's runs), `format.ts` and the console's `entry.ts`.

import { describeEntry } from '../console/entry';
import type { TabRun } from '../state/run';
import { formatPreview } from './format';

/** One line's entry in the results column. */
export interface Row {
  /** 1-based line. */
  line: number;
  /** What kind of entry: a value, console output, an error (runtime or syntax), or a warning. */
  kind: 'value' | 'console' | 'error' | 'warning';
  /** The text shown. */
  text: string;
  /** How many values the line produced, when more than one. */
  count: number | null;
  /** Whether the value differs from the previous run's. */
  changed: boolean;
  /** True when the row comes from a run of older code (see `TabRun.stale`). */
  outdated: boolean;
}

/**
 * Every row of a tab's results, by line.
 * @param run the tab's runs
 */
export function rows(run: TabRun | undefined): Map<number, Row> {
  const out = new Map<number, Row>();
  if (!run) return out;
  const shown = run.shown;
  if (shown) {
    const base = (line: number) => ({
      line,
      count: null,
      changed: run.changed.has(line),
      outdated: run.stale,
    });
    // Console output shows beside its line, as in the CLI, unless the line also has a value.
    for (const entry of shown.console) {
      if (entry.line === null || entry.error || entry.method.startsWith('group')) continue;
      const { text, tone } = describeEntry(entry, shown);
      const kind = tone === 'error' ? 'error' : tone === 'warning' ? 'warning' : 'console';
      out.set(entry.line, { ...base(entry.line), kind, text });
    }
    for (const [line, entry] of shown.values) {
      const latest = entry.values.at(-1);
      if (latest === undefined) continue;
      out.set(line, {
        ...base(line),
        kind: 'value',
        text: formatPreview(latest),
        count: entry.total > 1 ? entry.total : null,
      });
    }
    for (const [line, error] of shown.errors) {
      out.set(line, { ...base(line), kind: 'error', text: `${error.name}: ${error.message}` });
    }
  }
  const current = (line: number) => ({ line, count: null, changed: false, outdated: false });
  for (const warning of run.warnings) {
    if (!out.has(warning.line)) {
      out.set(warning.line, { ...current(warning.line), kind: 'warning', text: warning.message });
    }
  }
  for (const problem of run.problems) {
    out.set(problem.line, {
      ...current(problem.line),
      kind: 'error',
      text: `SyntaxError: ${problem.message}`,
    });
  }
  return out;
}

/**
 * Lines the editor should mark as errors: runtime errors of the shown run and syntax errors.
 * @param run the tab's runs
 */
export function errorLines(run: TabRun | undefined): number[] {
  if (!run) return [];
  const lines = new Set([...(run.shown?.errors.keys() ?? []), ...run.problems.map((p) => p.line)]);
  return [...lines].sort((a, b) => a - b);
}

/**
 * A row's visible text. An error drops its class name ("TypeError: "), which the red
 * says already, so a narrow column keeps the message's informative end; the title,
 * the accessible name, the inspector and the console keep the full text.
 */
export function shownText(row: Row): string {
  // Only when a message follows: `new Error()` keeps "Error: " rather than an empty row.
  return row.kind === 'error' ? row.text.replace(/^\w*Error: (?=.)/, '') : row.text;
}
