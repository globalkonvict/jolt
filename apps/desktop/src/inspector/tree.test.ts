// tree.test.ts: which rows the inspector draws as nodes open and values arrive.

import type { Preview } from '@jolt/protocol';
import { describe, expect, it } from 'vitest';
import { num, str } from '../test/build';
import { childrenOf, openSummary, visibleRows } from './tree';

const deep: Preview = { kind: 'truncated', summary: 'Object', handle: 7 };
const root: Preview = {
  kind: 'object',
  constructor: 'Object',
  entries: [
    { key: 'a', value: num(1) },
    { key: 'inner', value: deep },
  ],
  handle: null,
};

describe('visibleRows', () => {
  it('shows the root open with its children', () => {
    const rows = visibleRows(root, new Set(['root']), new Map());
    expect(rows.map((r) => [r.id, r.level, r.openable])).toEqual([
      ['root', 1, true],
      ['root/a', 2, false],
      ['root/inner', 2, true],
    ]);
    expect(rows[2]).toMatchObject({ fetch: 7, position: 2, siblings: 2 });
  });

  it('shows a loading row until a fetched level arrives, then its children', () => {
    const open = new Set(['root', 'root/inner']);
    expect(visibleRows(root, open, new Map()).at(-1)?.child).toMatchObject({ kind: 'note' });
    const arrived = new Map<number, Preview>([
      [
        7,
        {
          kind: 'object',
          constructor: 'Object',
          entries: [{ key: 'b', value: str('x') }],
          handle: null,
        },
      ],
    ]);
    const rows = visibleRows(root, open, arrived);
    expect(rows.at(-1)).toMatchObject({ id: 'root/inner/b', level: 3 });
    expect(rows.find((r) => r.id === 'root/inner')?.fetch).toBeNull();
  });
});

describe('openSummary', () => {
  it('names containers by kind and size, and leaves other values alone', () => {
    const arr: Preview = { kind: 'array', length: 120, items: [], handle: 1 };
    expect(openSummary(arr, new Map())).toBe('Array(120)');
    expect(openSummary(root, new Map())).toBe('Object');
    expect(openSummary(deep, new Map())).toBe('Object');
    expect(
      openSummary(deep, new Map([[7, { kind: 'map', size: 2, entries: [], handle: null }]])),
    ).toBe('Map(2)');
    expect(openSummary(num(1), new Map())).toBeNull();
  });
});

describe('childrenOf', () => {
  it('notes items that were left out', () => {
    const arr: Preview = { kind: 'array', length: 5, items: [num(1)], handle: 2 };
    expect(childrenOf(arr, new Map())?.at(-1)).toEqual({
      kind: 'note',
      text: '… 4 more not shown',
    });
  });

  it('opens maps, sets, settled promises and errors with stacks', () => {
    const map: Preview = {
      kind: 'map',
      size: 1,
      entries: [{ key: str('k'), value: num(1) }],
      handle: null,
    };
    expect(childrenOf(map, new Map())).toEqual([{ kind: 'value', key: '"k"', value: num(1) }]);
    const set: Preview = { kind: 'set', size: 1, items: [num(1)], handle: null };
    expect(childrenOf(set, new Map())).toHaveLength(1);
    expect(childrenOf({ kind: 'promise', state: 'pending', value: null }, new Map())).toBeNull();
    expect(
      childrenOf({ kind: 'promise', state: 'rejected', value: num(1) }, new Map())?.[0],
    ).toMatchObject({
      key: '<reason>',
    });
    const err: Preview = {
      kind: 'error',
      error: { name: 'Error', message: 'x', stack: 'Error: x\n  at 1', line: 1, column: 1 },
    };
    expect(childrenOf(err, new Map())?.[0]).toMatchObject({ kind: 'text', key: 'stack' });
    expect(childrenOf(num(1), new Map())).toBeNull();
  });
});
