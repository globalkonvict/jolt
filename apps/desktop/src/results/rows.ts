// rows.ts: what the results column shows on each line.
//
// Why it exists: a line can have a value (or several, from a loop), a runtime
// error, a syntax error or a warning. This decides which one wins and how it
// reads, as a pure function the tests can check.
// Talks to: `run.ts` (the tab's runs) and `format.ts`.

import { formatArgs, formatPreview } from './format';
import type { TabRun } from '../state/run';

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
    // Console output shows beside its line, as in the CLI, unless the line also has a value.
    for (const entry of shown.console) {
      if (entry.line === null || entry.error || entry.method.startsWith('group')) continue;
      out.set(entry.line, {
        line: entry.line,
        kind: 'console',
        text: formatArgs(entry.args),
        count: null,
        changed: run.changed.has(entry.line),
      });
    }
    for (const [line, entry] of shown.values) {
      const latest = entry.values.at(-1);
      if (latest === undefined) continue;
      out.set(line, {
        line,
        kind: 'value',
        text: formatPreview(latest),
        count: entry.total > 1 ? entry.total : null,
        changed: run.changed.has(line),
      });
    }
    for (const [line, error] of shown.errors) {
      out.set(line, {
        line,
        kind: 'error',
        text: `${error.name}: ${error.message}`,
        count: null,
        changed: run.changed.has(line),
      });
    }
  }
  for (const warning of run.warnings) {
    if (!out.has(warning.line)) {
      out.set(warning.line, {
        line: warning.line,
        kind: 'warning',
        text: warning.message,
        count: null,
        changed: false,
      });
    }
  }
  for (const problem of run.problems) {
    out.set(problem.line, {
      line: problem.line,
      kind: 'error',
      text: `SyntaxError: ${problem.message}`,
      count: null,
      changed: false,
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
