// groups.test.ts: which console entries show as groups open and close.

import { describe, expect, it } from 'vitest';
import type { ConsoleEntry } from '../state/run';
import { visibleEntries } from './groups';

const e = (id: number, method: string, depth: number): ConsoleEntry => ({
  id,
  method,
  depth,
  line: null,
  args: [],
  text: null,
  error: null,
});
const ids = (entries: ConsoleEntry[], flipped: number[] = []) =>
  visibleEntries(entries, new Set(flipped)).map((v) => v.entry.id);

describe('visibleEntries', () => {
  const nested = [
    e(1, 'group', 0),
    e(2, 'log', 1),
    e(3, 'group', 1),
    e(4, 'log', 2),
    e(5, 'log', 0),
  ];

  it('shows everything when every group is open', () => {
    expect(ids(nested)).toEqual([1, 2, 3, 4, 5]);
  });

  it('hides the contents of a closed group, nested ones with it', () => {
    expect(ids(nested, [1])).toEqual([1, 5]);
    expect(ids(nested, [3])).toEqual([1, 2, 3, 5]);
  });

  it('starts groupCollapsed closed, and a toggle opens it', () => {
    const list = [e(1, 'groupCollapsed', 0), e(2, 'log', 1)];
    expect(ids(list)).toEqual([1]);
    expect(ids(list, [1])).toEqual([1, 2]);
  });
});
