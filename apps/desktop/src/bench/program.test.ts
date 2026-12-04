// program.test.ts: the code a benchmark sends, and reading its results and state back.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EditorSelection, EditorState } from '@codemirror/state';
import type { StopReason } from '@jolt/protocol';
import { describe, expect, it } from 'vitest';
import { apply, begin, emptyTab, started } from '../state/run';
import { strings } from '../strings';
import { error, finished, str, value } from '../test/build';
import {
  type BenchCase,
  benchProgram,
  caseAtLine,
  casesFrom,
  outcomeOf,
  readResults,
  verdicts,
} from './program';

const one: BenchCase = { line: 2, endLine: 2, text: 'xs.map((x) => x * 2); // double' };
const two: BenchCase = { line: 3, endLine: 4, text: 'for (const x of xs)\n  ys.push(x);' };

describe('benchmark code', () => {
  it('appends one reported call after the tab’s code, each case closed on its own line', () => {
    const program = benchProgram('const xs = [1];\nconst ys = [];', [one, two]);
    expect(program.line).toBe(3);
    expect(program.code).toBe(
      'const xs = [1];\nconst ys = [];\n' +
        ';__jolt.v(3, 1, __jolt.bench([() => {\nxs.map((x) => x * 2); // double\n}, () => {\nfor (const x of xs)\n  ys.push(x);\n}]), true);\n',
    );
    expect(benchProgram('a\n', [one]).line).toBe(2);
    expect(benchProgram('', [one]).line).toBe(1);
  });

  it('tells which selection a line of the benchmark code came from', () => {
    // Line 3 is the call; then case 1 (line 4, `}` on 5), case 2 (lines 6-7, `}` on 8).
    expect([2, 3, 4, 5, 6, 7, 8, 9].map((line) => caseAtLine([one, two], 3, line))).toEqual([
      null,
      null,
      0,
      0,
      1,
      1,
      1,
      null,
    ]);
  });

  it('takes the non-empty selections in document order', () => {
    const state = EditorState.create({
      doc: 'const a = 1;\na + 1;\na * 2;\n',
      extensions: EditorState.allowMultipleSelections.of(true),
      selection: EditorSelection.create([
        EditorSelection.range(20, 26),
        EditorSelection.cursor(0),
        EditorSelection.range(13, 19),
      ]),
    });
    expect(casesFrom(state)).toEqual([
      { line: 2, endLine: 2, text: 'a + 1;' },
      { line: 3, endLine: 3, text: 'a * 2;' },
    ]);
  });
});

describe('benchmark results', () => {
  const text = JSON.stringify([
    { hz: 1000, rme: 1, samples: 20 },
    { hz: 400, rme: 2, samples: 20 },
    { hz: 985, rme: 1, samples: 20 },
    { error: 'async' },
  ]);

  it('reads the JSON the harness reports, and nothing else', () => {
    expect(readResults(str(text), 4)?.[1]).toEqual({ hz: 400, rme: 2, samples: 20 });
    expect(readResults(str(text), 3)).toBeNull();
    expect(
      readResults({ kind: 'string', value: text.slice(0, 10), length: text.length }, 4),
    ).toBeNull();
    expect(readResults(str('[{"hz":"fast"}]'), 1)).toBeNull();
    expect(readResults({ kind: 'number', value: '1' }, 1)).toBeNull();
    expect(readResults(undefined, 1)).toBeNull();
  });

  it('marks the fastest, calls an overlapping margin a tie, and says how much slower the rest are', () => {
    const results = readResults(str(text), 4) ?? [];
    expect(verdicts(results)).toEqual([
      { kind: 'fastest' },
      { kind: 'slower', times: 2.5 },
      { kind: 'tie' },
      { kind: 'none' },
    ]);
    expect(verdicts([{ hz: 5, rme: 1, samples: 5 }, { error: 'TypeError: x' }])).toEqual([
      { kind: 'none' },
      { kind: 'none' },
    ]);
  });
});

describe('benchmark state', () => {
  const cases = [one, two];

  it('is running until the results arrive, then done', () => {
    let run = begin(emptyTab(), 1);
    expect(outcomeOf(run, 3, cases)).toEqual({ state: 'running' });
    run = started(run, 1, { status: 'started', runId: 7, missingPackages: [], warnings: [] });
    run = apply(run, 1, [value(7, 3, str('[{"hz":2,"rme":0,"samples":5},{"error":"x"}]'))]);
    expect(outcomeOf(run, 3, cases)).toMatchObject({ state: 'done' });
  });

  it('names the selection that does not parse, or the line of the tab’s own code', () => {
    const fail = (line: number) =>
      outcomeOf(
        started(begin(emptyTab(), 1), 1, {
          status: 'syntaxError',
          problems: [{ line, column: 1, message: 'Unexpected token' }],
        }),
        3,
        cases,
      );
    expect(fail(6)).toEqual({
      state: 'failed',
      message: strings.bench.selectionSyntax(2, 'Unexpected token'),
    });
    expect(fail(1)).toEqual({
      state: 'failed',
      message: strings.bench.syntax(1, 'Unexpected token'),
    });
  });

  it('says when the tab’s code threw first, or the run was stopped by the time limit', () => {
    const base = started(begin(emptyTab(), 1), 1, {
      status: 'started',
      runId: 7,
      missingPackages: [],
      warnings: [],
    });
    const threw = apply(base, 1, [{ type: 'error', runId: 7, error: error(1, 'no') }, finished(7)]);
    expect(outcomeOf(threw, 3, cases)).toEqual({
      state: 'failed',
      message: strings.bench.setupThrew('TypeError: no'),
    });
    const late = apply(base, 1, [
      { type: 'stopped', runId: 7, reason: { kind: 'timeout', limitMs: 9000 } },
    ]);
    expect(outcomeOf(late, 3, cases)).toEqual({
      state: 'failed',
      message: strings.bench.timeout(9),
    });
    const stopped = (reason: StopReason) =>
      outcomeOf(apply(base, 1, [{ type: 'stopped', runId: 7, reason }]), 3, cases);
    expect(stopped({ kind: 'flood', limitBytesPerSec: 4_194_304 })).toEqual({
      state: 'failed',
      message: strings.bench.flood,
    });
    expect(stopped({ kind: 'crashed', exitCode: 3 })).toEqual({
      state: 'failed',
      message: strings.status.stopped({ kind: 'crashed', exitCode: 3 }),
    });
    expect(stopped({ kind: 'user' })).toEqual({ state: 'failed', message: strings.bench.stopped });
  });
});

// The browser preview replays a benchmark recorded from this exact code
// (`cargo run -p jolt-core --example record_fixtures`); e2e/bench.spec.ts selects these cases.
it('matches the recorded benchmark fixture (`pnpm reference` rewrites it)', () => {
  const snippet = readFileSync(resolve('fixtures/snippets/bench.ts'), 'utf8');
  const lines = snippet.split('\n');
  const program = benchProgram(snippet, [
    { line: 5, endLine: 5, text: lines[4] },
    { line: 7, endLine: 8, text: `${lines[6]}\n${lines[7]}` },
  ]).code;
  const fixture = resolve('fixtures/benchmarks/bench.ts');
  if (import.meta.env.MODE === 'reference') writeFileSync(fixture, program);
  expect(readFileSync(fixture, 'utf8')).toBe(program);
});
