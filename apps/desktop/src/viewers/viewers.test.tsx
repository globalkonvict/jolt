// viewers.test.tsx: when each viewer applies, and what each draws.

import type { Preview } from '@jolt/protocol';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { num, str } from '../test/build';
import { viewersFor } from './registry';

const none = { expanded: new Map(), onFetch: () => {}, label: 'Value' };
const obj = (pairs: Record<string, Preview>): Preview => ({
  kind: 'object',
  constructor: 'Object',
  entries: Object.entries(pairs).map(([key, value]) => ({ key, value })),
  handle: null,
});
const arr = (items: Preview[], length = items.length, handle: number | null = null): Preview => ({
  kind: 'array',
  length,
  items,
  handle,
});
const ids = (v: Preview) => viewersFor(v).map((x) => x.id);
const response = (body: Extract<Preview, { kind: 'response' }>['body'], type = 'text/plain') =>
  ({
    kind: 'response',
    status: 404,
    statusText: 'Not Found',
    url: 'http://x.test/a',
    headers: [['Content-Type', type]],
    body,
  }) as Preview;
const show = (v: Preview, id: string) => {
  const viewer = viewersFor(v).find((x) => x.id === id);
  if (!viewer) throw new Error(`${id} does not apply`);
  return render(<viewer.Component value={v} {...none} />);
};

describe('applies', () => {
  it('table: non-empty arrays of objects or of arrays only', () => {
    expect(ids(arr([obj({ a: num(1) })]))).toEqual(['table', 'tree']);
    expect(ids(arr([arr([num(1)])]))).toEqual(['table', 'tree']);
    expect(ids(arr([]))).toEqual(['tree']);
    expect(ids(arr([num(1)]))).toEqual(['tree']);
    expect(ids(arr([obj({}), arr([])]))).toEqual(['tree']);
    expect(ids(obj({ a: num(1) }))).toEqual(['tree']);
  });

  it('json: strings that parse as an object or array only', () => {
    expect(ids(str(' {"a":1} '))).toEqual(['json', 'tree']);
    expect(ids(str('[1]'))).toEqual(['json', 'tree']);
    expect(ids(str('{nope'))).toEqual(['tree']);
    expect(ids(str('42'))).toEqual(['tree']);
    expect(ids(num(1))).toEqual(['tree']);
  });

  it('response: response previews only', () => {
    expect(ids(response({ state: 'reading' }))).toEqual(['response', 'tree']);
    expect(ids(str('x'))).toEqual(['tree']);
  });
});

describe('table', () => {
  it('uses the union of keys in first-seen order and leaves missing cells empty', () => {
    show(arr([obj({ a: num(1) }), obj({ b: str('x'), a: num(2) })]), 'table');
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['(index)', 'a', 'b']);
    const first = screen.getAllByRole('row')[1];
    expect(
      within(first)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['1', '']);
  });

  it('numbers the columns of rows that are arrays', () => {
    show(arr([arr([num(1), num(2)]), arr([num(3)])]), 'table');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      '(index)',
      '0',
      '1',
    ]);
  });

  it('says how many rows a cut array leaves out', () => {
    show(arr([obj({ a: num(1) })], 101, 5), 'table');
    expect(screen.getByText('100 more rows not shown')).toBeTruthy();
  });

  it('shows only the columns console.table was asked for', async () => {
    const { Table } = await import('./Table');
    render(<Table value={arr([obj({ a: num(1), b: num(2) })])} label="t" columns={['b']} />);
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['(index)', 'b']);
  });

  it('prints an object or plain values as console.table does, values last', async () => {
    const { isConsoleTable, Table } = await import('./Table');
    const value = obj({ x: num(1), y: obj({ a: num(3) }) });
    expect([isConsoleTable(value), isConsoleTable(arr([num(1)])), isConsoleTable(num(1))]).toEqual([
      true,
      true,
      false,
    ]);
    // The inspector offers its table only for rows that are all objects or all arrays.
    expect(ids(value)).not.toContain('table');
    render(<Table value={value} label="t" />);
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      '(index)',
      'a',
      'Values',
    ]);
    expect(screen.getAllByRole('row').map((r) => r.textContent)).toEqual([
      '(index)aValues',
      'x1',
      'y3',
    ]);
  });
});

describe('json', () => {
  it('draws the parsed text with the value tree', () => {
    show(str('{"id":1,"tags":["a"],"ok":true,"n":null}'), 'json');
    expect(screen.getByRole('tree')).toBeTruthy();
    expect(
      screen
        .getAllByRole('treeitem')
        .map((i) => i.textContent)
        .join(),
    ).toContain('id');
  });
});

describe('response', () => {
  it('shows status, headers and a text body', () => {
    show(response({ state: 'text', value: 'gone', length: 4, complete: true }), 'response');
    expect(screen.getByText('404 Not Found')).toBeTruthy();
    expect(screen.getByText('Content-Type')).toBeTruthy();
    expect(screen.getByText('gone')).toBeTruthy();
  });

  it('draws a JSON body as a tree', () => {
    show(
      response({ state: 'text', value: '{"a":1}', length: 7, complete: true }, 'application/json'),
      'response',
    );
    expect(screen.getByRole('tree')).toBeTruthy();
  });

  it('says so for a body still reading', () => {
    show(response({ state: 'reading' }), 'response');
    expect(screen.getByText('Reading the body…')).toBeTruthy();
  });

  it('gives the reason for a body that was not read', () => {
    show(response({ state: 'notRead', reason: 'Binary content.' }), 'response');
    expect(screen.getByText('Binary content.')).toBeTruthy();
  });

  it('says an empty body is empty', () => {
    show(response({ state: 'text', value: '', length: 0, complete: true }), 'response');
    expect(screen.getByText('Empty body.')).toBeTruthy();
  });

  it('says a body was cut short', () => {
    show(response({ state: 'text', value: 'ab', length: 50, complete: true }), 'response');
    expect(screen.getByText(/The first 2 of 50 characters/)).toBeTruthy();
  });
});
