// format.test.ts: one-line previews, which must match the CLI's output.

import type { Preview } from '@jolt/protocol';
import { describe, expect, it } from 'vitest';
import { num, str } from '../test/build';
import { formatArgs, formatPreview } from './format';

const cases: [Preview, string][] = [
  [{ kind: 'undefined' }, 'undefined'],
  [{ kind: 'boolean', value: true }, 'true'],
  [{ kind: 'bigint', value: '12' }, '12n'],
  [{ kind: 'string', value: 'ab', length: 5 }, '"ab"… 3 more characters'],
  [{ kind: 'symbol', description: null }, 'Symbol()'],
  [{ kind: 'function', name: 'f', flavor: 'async' }, '[AsyncFunction: f]'],
  [{ kind: 'function', name: '', flavor: 'class' }, '[class (anonymous)]'],
  [{ kind: 'array', length: 3, items: [num(1)], handle: 4 }, '[ 1, … 2 more ]'],
  [{ kind: 'array', length: 0, items: [], handle: null }, '[]'],
  [
    { kind: 'typedArray', constructor: 'Uint8Array', length: 1, items: [num(7)], handle: null },
    'Uint8Array(1) [ 7 ]',
  ],
  [
    {
      kind: 'object',
      constructor: 'Point',
      entries: [{ key: 'my key', value: num(1) }],
      handle: 2,
    },
    'Point { "my key": 1, … }',
  ],
  [{ kind: 'object', constructor: null, entries: [], handle: null }, '[Object: null prototype] {}'],
  [
    { kind: 'map', size: 1, entries: [{ key: str('a'), value: num(1) }], handle: null },
    'Map(1) { "a" => 1 }',
  ],
  [{ kind: 'set', size: 2, items: [num(1)], handle: 3 }, 'Set(2) { 1, … 1 more }'],
  [{ kind: 'date', iso: null }, 'Invalid Date'],
  [{ kind: 'regexp', source: 'a+', flags: 'g' }, '/a+/g'],
  [{ kind: 'promise', state: 'pending', value: null }, 'Promise { <pending> }'],
  [{ kind: 'promise', state: 'rejected', value: str('no') }, 'Promise { <rejected> "no" }'],
  [{ kind: 'circular' }, '[Circular]'],
  [{ kind: 'truncated', summary: 'Object', handle: 1 }, '[Object]'],
  [{ kind: 'getter' }, '[Getter]'],
  [{ kind: 'other', description: 'WeakMap' }, '[WeakMap]'],
  [
    {
      kind: 'response',
      status: 404,
      statusText: '',
      url: 'https://example.com/x',
      headers: [],
      body: { state: 'reading' },
    },
    'Response { 404 https://example.com/x }',
  ],
  [
    {
      kind: 'error',
      error: { name: 'Error', message: 'a\nb', stack: null, line: null, column: null },
    },
    'Error: a\\nb',
  ],
];

describe('formatPreview', () => {
  it.each(cases)('formats %j', (value, text) => {
    expect(formatPreview(value)).toBe(text);
  });
});

describe('formatArgs', () => {
  it('prints strings raw, on one line, and other values as previews', () => {
    expect(formatArgs([str('sum\nof'), num(55)])).toBe('sum\\nof 55');
  });
});
