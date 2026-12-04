// compare.test.ts: which lines differ between runtimes, and when there is no verdict yet.

import type { Preview } from '@jolt/protocol';
import { describe, expect, it } from 'vitest';
import { apply, begin, emptyTab, started, type TabRun } from '../state/run';
import { error, finished, log, num, str, value } from '../test/build';
import { compareRuns } from './compare';

function tabWith(events: Parameters<typeof apply>[2], done = true): TabRun {
  const tab = started(begin(emptyTab(), 1), 1, {
    status: 'started',
    runId: 1,
    warnings: [],
    missingPackages: [],
  });
  return apply(tab, 1, done ? [...events, finished(1)] : events);
}

const array = (handle: number): Preview => ({
  kind: 'array',
  length: 200,
  items: [num(1)],
  handle,
});

describe('compareRuns', () => {
  it('marks lines whose values, errors or console output differ, and only those', () => {
    const node = tabWith([
      value(1, 1, str('node')),
      value(1, 2, num(3)),
      value(1, 3, array(4)),
      { type: 'error', runId: 1, error: error(4, "Cannot read properties of null (reading 'x')") },
      log(1, 5, [str('same')]),
      value(1, 7, { kind: 'error', error: { ...error(7, 'boom'), column: 1 } }),
    ]);
    const bun = tabWith([
      value(1, 1, str('bun')),
      value(1, 2, num(3)),
      // Equal values carry different handles in different runs.
      value(1, 3, array(9)),
      { type: 'error', runId: 1, error: error(4, 'null is not an object') },
      log(1, 5, [str('same')]),
      value(1, 6, num(1)),
      // The same Error value: only its stack and column differ.
      value(1, 7, {
        kind: 'error',
        error: { ...error(7, 'boom'), column: 5, stack: 'Error: boom\n    at err.js:1:5' },
      }),
    ]);
    const { lines, differing } = compareRuns([node, bun]);
    const differs = [...lines].filter(([, l]) => l.differs).map(([line]) => line);
    expect(differs.sort()).toEqual([1, 4, 6]);
    expect(differing).toBe(3);
    expect(lines.get(6)?.cells.map((c) => c?.text ?? null)).toEqual([null, '1']);
    expect(lines.get(2)?.cells.map((c) => c?.text)).toEqual(['3', '3']);
  });

  it('gives no verdict while a runtime is still running', () => {
    const done = tabWith([value(1, 1, num(1))]);
    const running = tabWith([value(1, 1, num(2))], false);
    const result = compareRuns([done, running]);
    expect(result.differing).toBeNull();
    expect(result.lines.get(1)?.differs).toBe(false);
    expect(compareRuns([done, undefined]).differing).toBeNull();
  });
});
