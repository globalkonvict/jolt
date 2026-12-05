// run.test.ts: the rules that keep results from being wrong or stale.

import { describe, expect, it } from 'vitest';
import { error, finished, log, num, str, value } from '../test/build';
import {
  apply,
  begin,
  CONSOLE_LIMIT,
  emptyTab,
  failed,
  isRunning,
  lineText,
  remap,
  reveal,
  started,
  type TabRun,
} from './run';

const ok = (runId: number) => ({
  status: 'started' as const,
  runId,
  warnings: [],
  missingPackages: [],
});

/** A tab whose run `token` (run id `runId`) has started. */
function startedTab(token = 1, runId = 10, tab: TabRun = emptyTab()): TabRun {
  return started(begin(tab, token), token, ok(runId));
}

describe('a run', () => {
  it('stays off screen until it finishes, then swaps in', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [value(10, 2, num(3))]);
    expect(tab.shown).toBeNull();
    expect(isRunning(tab)).toBe(true);
    tab = apply(tab, 1, [finished(10)]);
    expect(tab.pending).toBeNull();
    expect(tab.shown?.values.get(2)?.values).toEqual([num(3)]);
    expect(tab.shown?.durationMs).toBe(1.5);
    expect(isRunning(tab)).toBe(false);
  });

  it('accepts events that arrive before the start reply', () => {
    let tab = begin(emptyTab(), 1);
    tab = apply(tab, 1, [value(10, 1, num(1))]);
    tab = started(tab, 1, ok(10));
    expect(tab.pending?.values.get(1)).toBeDefined();
  });

  it('drops events from an older request', () => {
    let tab = startedTab(1, 10);
    tab = startedTab(2, 11, tab);
    const before = tab;
    expect(apply(tab, 1, [value(10, 1, num(9)), finished(10)])).toBe(before);
  });

  it('drops events whose run id is not the run’s', () => {
    let tab = startedTab(1, 10);
    tab = apply(tab, 1, [value(99, 1, num(9)), finished(10)]);
    expect(tab.shown?.values.size).toBe(0);
  });

  it('takes the start reply even when the run finished and swapped in first', () => {
    let tab = begin(emptyTab(), 1);
    tab = apply(tab, 1, [value(10, 1, num(1)), finished(10)]);
    expect(tab.shown?.runId).toBeNull();
    tab = started(tab, 1, { ...ok(10), missingPackages: ['left-pad'] });
    // The run id is what lets the inspector expand this run's values.
    expect(tab.shown?.runId).toBe(10);
    expect(tab.missing).toEqual(['left-pad']);
    expect(started(tab, 2, ok(11))).toBe(tab);
  });

  it('reveals a slow run after the timer, keeping later events', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [{ type: 'runStarted', runId: 10 }, value(10, 1, num(1))]);
    tab = reveal(tab, 1);
    expect(tab.shown?.status).toBe('running');
    tab = apply(tab, 1, [value(10, 2, num(2)), finished(10)]);
    expect(tab.shown?.values.size).toBe(2);
    expect(reveal(tab, 1)).toBe(tab);
  });

  it('marks lines whose text changed since the shown run', () => {
    let tab = startedTab(1, 10);
    tab = apply(tab, 1, [value(10, 1, num(1)), value(10, 2, num(2)), finished(10)]);
    expect(tab.changed.size).toBe(0);
    tab = startedTab(2, 11, tab);
    tab = apply(tab, 2, [
      value(11, 1, num(1)),
      value(11, 2, num(5)),
      log(11, 3, [str('hi')]),
      finished(11),
    ]);
    expect([...tab.changed]).toEqual([2, 3]);
  });

  it('keeps the shown run and reports problems on a syntax error', () => {
    let tab = startedTab(1, 10);
    tab = apply(tab, 1, [value(10, 1, num(1)), finished(10)]);
    tab = begin(tab, 2);
    tab = started(tab, 2, {
      status: 'syntaxError',
      problems: [{ message: 'Unexpected', line: 1, column: 3 }],
    });
    expect(tab.pending).toBeNull();
    expect(tab.shown?.values.get(1)).toBeDefined();
    expect(tab.problems).toHaveLength(1);
    expect(tab.stale).toBe(true);
    tab = apply(startedTab(3, 12, tab), 3, [finished(12)]);
    expect(tab.problems).toHaveLength(0);
    expect(tab.stale).toBe(false);
  });

  it('forgets a request that failed to start', () => {
    const tab = begin(emptyTab(), 1);
    expect(failed(tab, 1)).toMatchObject({ pending: null, stale: true });
    expect(failed(tab, 2)).toBe(tab);
  });

  it('records errors once per line, and in the console', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [
      { type: 'error', runId: 10, error: error(4, 'first') },
      { type: 'error', runId: 10, error: error(4, 'second') },
      finished(10),
    ]);
    expect(tab.shown?.errors.get(4)?.message).toBe('first');
    expect(tab.shown?.console.map((e) => e.method)).toEqual(['error', 'error']);
    const shown = tab.shown;
    expect(shown && lineText(shown, 4)).toBe('TypeError: first');
  });

  it('keeps loop values by iteration and counts capped lines', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [
      value(10, 3, num(0), 0),
      value(10, 3, num(1), 1),
      { type: 'finished', runId: 10, durationMs: 1, capped: [{ line: 3, count: 500 }] },
    ]);
    expect(tab.shown?.values.get(3)).toMatchObject({ values: [num(0), num(1)], total: 500 });
  });

  it('indents console groups and records stops and raw output', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [
      log(10, 1, [str('a')], 'group'),
      log(10, 2, [str('b')]),
      log(10, 3, [], 'groupEnd'),
      log(10, 4, [str('c')]),
      { type: 'output', runId: 10, stream: 'stdout', text: 'raw' },
      { type: 'stopped', runId: 10, reason: { kind: 'user' } },
    ]);
    const run = tab.shown;
    if (!run) throw new Error('the run should be on screen');
    expect(run.console.map((e) => [e.method, e.depth])).toEqual([
      ['group', 0],
      ['log', 1],
      ['log', 0],
      ['stdout', 0],
      ['stopped', 0],
    ]);
    expect(run.status).toBe('stopped');
    expect(run.stop).toEqual({ kind: 'user' });
  });

  it('ignores a groupEnd with no open group', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [
      log(10, 1, [], 'groupEnd'),
      log(10, 2, [str('a')], 'groupCollapsed'),
      log(10, 3, [str('b')]),
      log(10, 4, [], 'groupEnd'),
      log(10, 5, [], 'groupEnd'),
      log(10, 6, [str('c')]),
      finished(10),
    ]);
    expect(tab.shown?.console.map((e) => e.depth)).toEqual([0, 1, 0]);
  });

  it('keeps only the newest console rows', () => {
    let tab = startedTab();
    const events = Array.from({ length: CONSOLE_LIMIT + 5 }, (_, i) => log(10, 1, [num(i)]));
    tab = apply(tab, 1, events);
    expect(tab.pending?.console).toHaveLength(CONSOLE_LIMIT);
    expect(tab.pending?.console[0].args).toEqual([num(5)]);
  });
});

describe('remap', () => {
  it('moves results with their lines and drops deleted ones', () => {
    let tab = startedTab();
    tab = apply(tab, 1, [
      value(10, 1, num(1)),
      value(10, 2, num(2)),
      log(10, 2, [str('x')]),
      finished(10),
    ]);
    tab = { ...tab, problems: [{ message: 'p', line: 2, column: 1 }], changed: new Set([1, 2]) };
    const moved = remap(tab, (line) => (line === 1 ? null : line + 1));
    expect([...(moved.shown?.values.keys() ?? [])]).toEqual([3]);
    expect(moved.shown?.console[0].line).toBe(3);
    expect(moved.problems[0].line).toBe(3);
    expect([...moved.changed]).toEqual([3]);
  });
});
