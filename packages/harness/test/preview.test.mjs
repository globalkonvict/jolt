// Unit tests for preview.mjs: every value kind, the limits, and the promise
// that showing a value never runs user code. Run with `node --test test/`.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { errorInfo, Handles, LIMITS, preview, previewAll } from '../preview.mjs';

/** @param {unknown} value */
const show = (value) => preview(value, new Handles());

test('primitives survive JSON, including -0, NaN and big integers', () => {
  assert.deepEqual(show(-0), { kind: 'number', value: '-0' });
  assert.deepEqual(show(Number.NaN), { kind: 'number', value: 'NaN' });
  assert.deepEqual(show(2n ** 64n), { kind: 'bigint', value: '18446744073709551616' });
  assert.deepEqual(show(undefined), { kind: 'undefined' });
  assert.deepEqual(show(null), { kind: 'null' });
  assert.deepEqual(show(Symbol()), { kind: 'symbol', description: null });
});

test('long strings are cut short but keep their length, and lone surrogates are replaced', () => {
  const long = show('x'.repeat(LIMITS.stringLength + 5));
  assert.equal(long.kind === 'string' && long.value.length, LIMITS.stringLength);
  assert.equal(long.kind === 'string' && long.length, LIMITS.stringLength + 5);
  assert.deepEqual(show('\ud800a'), { kind: 'string', value: '�a', length: 2 });
});

test('cycles become circular and shared values are shown twice', () => {
  /** @type {Record<string, unknown>} */
  const a = { n: 1 };
  a.self = a;
  const shared = { s: 1 };
  const result = show({ a, x: shared, y: shared });
  const text = JSON.stringify(result);
  assert.match(text, /"kind":"circular"/);
  assert.equal(text.match(/"key":"s"/g)?.length, 2);
});

test('getters are shown, never called', () => {
  let called = false;
  const result = show({
    get g() {
      called = true;
      return 1;
    },
  });
  assert.equal(called, false);
  assert.deepEqual(result.kind === 'object' && result.entries[0], {
    key: 'g',
    value: { kind: 'getter' },
  });
});

test('deep values are truncated with a handle that expands one level further', () => {
  const handles = new Handles();
  const deep = { a: { b: { c: { d: 1 } } } };
  const text = JSON.stringify(preview(deep, handles));
  const handle = Number(/"kind":"truncated","summary":"Object","handle":(\d+)/.exec(text)?.[1]);
  assert.deepEqual(preview(handles.get(handle), handles), {
    kind: 'object',
    constructor: 'Object',
    entries: [{ key: 'd', value: { kind: 'number', value: '1' } }],
    handle: null,
  });
});

test('holes in an array are shown as empty, not as undefined', () => {
  // Indexes 0 and 3 are holes; index 2 holds a real `undefined`.
  const holey = new Array(4);
  holey[1] = 1;
  holey[2] = undefined;
  const result = show(holey);
  assert.equal(result.kind, 'array');
  if (result.kind !== 'array') return;
  assert.equal(result.length, 4);
  assert.deepEqual(result.items, [
    { kind: 'other', description: 'empty' },
    { kind: 'number', value: '1' },
    { kind: 'undefined' },
    { kind: 'other', description: 'empty' },
  ]);
});

test('big arrays show the first items and a handle', () => {
  const result = show(Array.from({ length: LIMITS.items + 1 }, (_, i) => i));
  assert.equal(result.kind, 'array');
  if (result.kind !== 'array') return;
  assert.equal(result.length, LIMITS.items + 1);
  assert.equal(result.items.length, LIMITS.items);
  assert.equal(typeof result.handle, 'number');
});

test('built-in kinds', () => {
  class Point {
    x = 1;
  }
  assert.equal(JSON.stringify(show(new Point())).includes('"constructor":"Point"'), true);
  assert.deepEqual(show(Object.create(null)), {
    kind: 'object',
    constructor: null,
    entries: [],
    handle: null,
  });
  assert.deepEqual(show(new Date(0)), { kind: 'date', iso: '1970-01-01T00:00:00.000Z' });
  assert.deepEqual(show(new Date(Number.NaN)), { kind: 'date', iso: null });
  assert.deepEqual(show(/a+/gi), { kind: 'regexp', source: 'a+', flags: 'gi' });
  assert.deepEqual(show(Promise.resolve(1)), { kind: 'promise', state: 'pending', value: null });
  assert.deepEqual(show(new Map([[1, 'a']])).kind, 'map');
  assert.deepEqual(show(new Set([1])).kind, 'set');
  assert.deepEqual(show(new Uint8Array([7])), {
    kind: 'typedArray',
    constructor: 'Uint8Array',
    length: 1,
    items: [{ kind: 'number', value: '7' }],
    handle: null,
  });
  assert.deepEqual(show(new WeakMap()), { kind: 'other', description: 'WeakMap' });
});

test('function flavours', () => {
  assert.deepEqual(
    show(async function named() {}),
    { kind: 'function', name: 'named', flavor: 'async' },
  );
  assert.deepEqual(show(function* gen() {}).kind === 'function' && show(function* gen() {}), {
    kind: 'function',
    name: 'gen',
    flavor: 'generator',
  });
  assert.deepEqual(show(class K {}), { kind: 'function', name: 'K', flavor: 'class' });
  assert.deepEqual(
    show(() => 1),
    { kind: 'function', name: '', flavor: 'plain' },
  );
});

test('a proxy that throws on inspection does not break the preview', () => {
  const hostile = new Proxy(
    {},
    {
      ownKeys() {
        throw new Error('no');
      },
    },
  );
  assert.deepEqual(show(hostile), { kind: 'other', description: 'unreadable value' });
});

test('errorInfo describes errors and other thrown values', () => {
  const info = errorInfo(new RangeError('bad'));
  assert.equal(info.name, 'RangeError');
  assert.equal(info.message, 'bad');
  assert.match(info.stack ?? '', /RangeError: bad/);
  assert.deepEqual(errorInfo(42), {
    name: 'Error',
    message: '42',
    stack: null,
    line: null,
    column: null,
  });
});

test('many large values in one event share a budget that fits the 1 MiB line limit', () => {
  const big = '\u0001'.repeat(LIMITS.stringLength); // escapes to 6 bytes per character
  const handles = new Handles();
  const event = (/** @type {unknown} */ value) => Buffer.byteLength(JSON.stringify(value));
  assert.ok(event(preview(Array(100).fill(big), handles)) < 1024 * 1024);
  assert.ok(event(previewAll(Array(300).fill(big), handles)) < 1024 * 1024);
  const errors = Array.from({ length: 100 }, () => new Error(big));
  assert.ok(event(preview(errors, handles)) < 1024 * 1024);
  // Each string still reports its real length, so a viewer can show it was cut.
  const [first, last] = previewAll([big, big + big], handles);
  assert.equal(first.kind === 'string' && first.length, LIMITS.stringLength);
  assert.equal(last.kind === 'string' && last.length, 2 * LIMITS.stringLength);
});
