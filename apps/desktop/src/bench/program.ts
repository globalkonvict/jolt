// program.ts: benchmark mode's pure parts: the code a benchmark sends, and its results read back.
//
// Why it exists: benchmark mode (BUILD_BRIEF section 3.3, ADR 0025) runs the
// tab's code once as setup, then times each selection in the harness's
// `__jolt.bench`, with instrumentation off. Building that code and reading
// the JSON it reports are pure, so they are tested without a runtime.
// Talks to: CodeMirror's editor state (the selections, and those kept in `kept.ts`); the harness's
// `bench.mjs` (the result format, docs/reference/protocol.md); `run.ts` (the
// benchmark run's state).

import type { EditorState } from '@codemirror/state';
import type { Preview } from '@jolt/protocol';
import type { TabRun } from '../state/run';
import { strings } from '../strings';
import { keptSpans } from './kept';

/** One selection to time. */
export interface BenchCase {
  /** First and last line it covers, 1-based. */
  line: number;
  endLine: number;
  /** Its code. */
  text: string;
}

/** One case's result: ops/sec with its 95% margin of error in percent, or why it was not timed. */
export type BenchResult = { hz: number; rme: number; samples: number } | { error: string };

/** How a case compares with the fastest. */
export type Verdict =
  | { kind: 'fastest' }
  | { kind: 'tie' }
  | { kind: 'slower'; times: number }
  | { kind: 'none' };

/** About how long the harness spends on one case: calibration, 100 ms warm-up, 500 ms of samples. */
export const ESTIMATED_MS_PER_CASE = 700;
/** Run time allowed per case on top of the run timeout, so a slow case still finishes. */
export const BENCH_MS_PER_CASE = 2_000;

/**
 * The selections to time, in document order: the ones kept with "Keep selection
 * for benchmark" and the editor's non-empty selections, each piece once.
 * @param state the editor's state
 */
export function casesFrom(state: EditorState): BenchCase[] {
  const spans = [
    ...keptSpans(state),
    ...state.selection.ranges.filter((range) => !range.empty),
  ].sort((a, b) => a.from - b.from || a.to - b.to);
  return spans
    .filter((s, i) => i === 0 || s.from !== spans[i - 1].from || s.to !== spans[i - 1].to)
    .map((s) => ({
      line: state.doc.lineAt(s.from).number,
      endLine: state.doc.lineAt(s.to).number,
      text: state.sliceDoc(s.from, s.to),
    }));
}

/**
 * The code a benchmark runs: the tab's code unchanged, then one line that times
 * each case and reports the results as the value of line `line`.
 * @param code the tab's code
 * @param cases the selections
 */
export function benchProgram(
  code: string,
  cases: readonly BenchCase[],
): { code: string; line: number } {
  const body = code.endsWith('\n') || code === '' ? code : `${code}\n`;
  const line = body.split('\n').length;
  // A newline before each closing brace, so a selection ending in a `//` comment cannot hide it.
  const fns = cases.map((c) => `() => {\n${c.text}\n}`).join(', ');
  return { code: `${body};__jolt.v(${line}, 1, __jolt.bench([${fns}]), true);\n`, line };
}

/**
 * Which selection a line of the benchmark code belongs to, as a 0-based index,
 * or null for the tab's own lines and the call's first line.
 * @param cases the selections, as passed to {@link benchProgram}
 * @param callLine the line {@link benchProgram} returned
 * @param line a 1-based line of the benchmark code
 */
export function caseAtLine(
  cases: readonly BenchCase[],
  callLine: number,
  line: number,
): number | null {
  // Each case starts on the line after the one before it ends, and ends with a line holding `}`.
  let first = callLine + 1;
  for (const [index, c] of cases.entries()) {
    const last = first + c.text.split('\n').length - 1;
    if (line >= first && line <= last + 1) return index;
    first = last + 2;
  }
  return null;
}

/**
 * The results a benchmark reported, or null if it reported none that can be read.
 * @param value the value of the benchmark's line
 * @param count how many cases were sent
 */
export function readResults(value: Preview | undefined, count: number): BenchResult[] | null {
  if (value?.kind !== 'string' || value.value.length < value.length) return null;
  try {
    const parsed: unknown = JSON.parse(value.value);
    if (!Array.isArray(parsed) || parsed.length !== count) return null;
    return parsed.every(isResult) ? parsed : null;
  } catch {
    return null;
  }
}

function isResult(item: unknown): item is BenchResult {
  if (typeof item !== 'object' || item === null) return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.error === 'string' ||
    (typeof r.hz === 'number' && typeof r.rme === 'number' && typeof r.samples === 'number')
  );
}

/**
 * How each result compares with the fastest. A case whose margin of error
 * overlaps the fastest's is a tie: the difference may be noise.
 * @param results the results
 */
export function verdicts(results: readonly BenchResult[]): Verdict[] {
  const timed = results.filter((r): r is Extract<BenchResult, { hz: number }> => 'hz' in r);
  if (timed.length < 2) return results.map(() => ({ kind: 'none' }));
  const fastest = timed.reduce((a, b) => (b.hz > a.hz ? b : a));
  const floor = fastest.hz * (1 - fastest.rme / 100);
  return results.map((r) => {
    if (!('hz' in r)) return { kind: 'none' };
    if (r === fastest) return { kind: 'fastest' };
    if (r.hz * (1 + r.rme / 100) >= floor) return { kind: 'tie' };
    return { kind: 'slower', times: fastest.hz / r.hz };
  });
}

/** Where a benchmark is: measuring, done, or stopped short with the reason why. */
export type Outcome =
  | { state: 'running' }
  | { state: 'done'; results: BenchResult[] }
  | { state: 'failed'; message: string };

/**
 * Reads a benchmark run's state.
 * @param run the run, under the tab's benchmark key
 * @param line the line {@link benchProgram} returned
 * @param cases the selections it timed
 */
export function outcomeOf(
  run: TabRun | undefined,
  line: number,
  cases: readonly BenchCase[],
): Outcome {
  if (!run) return { state: 'running' };
  if (run.pending) {
    // A newer attempt: older problems and results no longer count.
    const early = readResults(run.pending.values.get(line)?.values.at(-1), cases.length);
    return early ? { state: 'done', results: early } : { state: 'running' };
  }
  const problem = run.problems[0];
  if (problem) {
    const index = caseAtLine(cases, line, problem.line);
    const message =
      index === null
        ? strings.bench.syntax(problem.line, problem.message)
        : strings.bench.selectionSyntax(index + 1, problem.message);
    return { state: 'failed', message };
  }
  const shown = run.shown;
  if (run.stale || !shown) return { state: 'failed', message: strings.bench.failed };
  const results = readResults(shown.values.get(line)?.values.at(-1), cases.length);
  if (results) return { state: 'done', results };
  if (shown.status === 'starting' || shown.status === 'running') return { state: 'running' };
  const error = shown.console.find((entry) => entry.error !== null)?.error;
  if (error)
    return {
      state: 'failed',
      message: strings.bench.setupThrew(`${error.name}: ${error.message}`),
    };
  if (shown.stop?.kind === 'timeout') {
    return {
      state: 'failed',
      message: strings.bench.timeout(Math.round(shown.stop.limitMs / 1000)),
    };
  }
  if (shown.stop?.kind === 'flood') return { state: 'failed', message: strings.bench.flood };
  if (shown.stop?.kind === 'crashed') {
    return { state: 'failed', message: strings.status.stopped(shown.stop) };
  }
  return { state: 'failed', message: strings.bench.stopped };
}
