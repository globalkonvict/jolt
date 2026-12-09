// rows.test.ts: which entry each line of the results column shows.

import { describe, expect, it } from 'vitest';
import { apply, begin, emptyTab, started, type TabRun } from '../state/run';
import { error, finished, log, num, str, value } from '../test/build';
import { errorLines, rows, shownText } from './rows';

function tabWith(events: Parameters<typeof apply>[2], extra: Partial<TabRun> = {}): TabRun {
  const tab = started(begin(emptyTab(), 1), 1, {
    status: 'started',
    runId: 1,
    warnings: [],
    missingPackages: [],
  });
  return { ...apply(tab, 1, [...events, finished(1)]), ...extra };
}

describe('rows', () => {
  it('is empty before any run', () => {
    expect(rows(undefined).size).toBe(0);
    expect(errorLines(undefined)).toEqual([]);
  });

  it('shows the latest value, with a count for loops', () => {
    const tab = tabWith([value(1, 2, num(1), 0), value(1, 2, num(2), 1)]);
    expect(rows(tab).get(2)).toMatchObject({ kind: 'value', text: '2', count: 2 });
  });

  it('keeps every value and every print of a line, oldest first', () => {
    const tab = tabWith([
      value(1, 2, num(1), 0),
      value(1, 2, num(2), 1),
      log(1, 3, [str('a')]),
      log(1, 3, [str('b')], 'warn'),
      log(1, 4, [str('once')]),
    ]);
    const all = rows(tab);
    expect(all.get(2)?.history).toEqual([
      { kind: 'value', text: '1' },
      { kind: 'value', text: '2' },
    ]);
    expect(all.get(3)).toMatchObject({ kind: 'warning', text: 'b', count: 2 });
    expect(all.get(3)?.history).toEqual([
      { kind: 'console', text: 'a' },
      { kind: 'warning', text: 'b' },
    ]);
    expect(all.get(4)).toMatchObject({ count: null, history: [{ kind: 'console', text: 'once' }] });
  });

  it('prefers syntax errors, then runtime errors, then values, then console output', () => {
    const tab = tabWith(
      [
        log(1, 1, [str('logged')]),
        log(1, 2, [str('logged')]),
        value(1, 2, num(5)),
        value(1, 3, num(5)),
        { type: 'error', runId: 1, error: error(3, 'bad') },
      ],
      {
        problems: [{ message: 'Unexpected token', line: 4, column: 1 }],
        warnings: [
          { message: 'nothing to report', line: 4, column: 1 },
          { message: 'nothing to report', line: 6, column: 1 },
        ],
      },
    );
    const all = rows(tab);
    expect(all.get(1)).toMatchObject({ kind: 'console', text: 'logged', outdated: false });
    expect(all.get(2)).toMatchObject({ kind: 'value', text: '5' });
    expect(all.get(3)).toMatchObject({ kind: 'error', text: 'TypeError: bad' });
    expect(all.get(4)).toMatchObject({ kind: 'error', text: 'SyntaxError: Unexpected token' });
    expect(all.get(6)).toMatchObject({ kind: 'warning' });
    expect(errorLines(tab)).toEqual([3, 4]);
  });

  it('colours console warnings and errors as the console does', () => {
    const tab = tabWith([
      log(1, 1, [str('careful')], 'warn'),
      log(1, 2, [str('Assertion failed')], 'error'),
    ]);
    expect(rows(tab).get(1)?.kind).toBe('warning');
    expect(rows(tab).get(2)?.kind).toBe('error');
  });

  it('marks rows of older code as outdated, but never a current syntax error', () => {
    const tab = tabWith([value(1, 1, num(1))], {
      stale: true,
      problems: [{ message: 'Unexpected token', line: 2, column: 1 }],
    });
    expect(rows(tab).get(1)?.outdated).toBe(true);
    expect(rows(tab).get(2)?.outdated).toBe(false);
  });

  it('leaves console groups out of the column', () => {
    const tab = tabWith([log(1, 1, [str('title')], 'group')]);
    expect(rows(tab).has(1)).toBe(false);
  });
});

describe('shownText', () => {
  it('drops an error’s class name so the message shows, and leaves other rows alone', () => {
    const row = { line: 1, count: null, history: [], changed: false, outdated: false } as const;
    expect(shownText({ ...row, kind: 'error', text: "TypeError: Cannot read 'x'" })).toBe(
      "Cannot read 'x'",
    );
    expect(shownText({ ...row, kind: 'error', text: 'SyntaxError: Unexpected token' })).toBe(
      'Unexpected token',
    );
    expect(shownText({ ...row, kind: 'error', text: 'Oops: no prefix' })).toBe('Oops: no prefix');
    // `throw new Error()` has no message: the class name is all there is to show.
    expect(shownText({ ...row, kind: 'error', text: 'Error: ' })).toBe('Error: ');
    expect(shownText({ ...row, kind: 'value', text: 'Error: in a string' })).toBe(
      'Error: in a string',
    );
  });
});
