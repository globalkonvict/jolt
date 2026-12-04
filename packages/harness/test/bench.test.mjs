// Unit tests for bench.mjs: rates and margins, a case that throws, an async
// case, and the statistics on known numbers. Run with `node --test test/`.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bench, summary } from '../bench.mjs';

test('each case gets a rate, a margin and at least five samples, in order', () => {
  const xs = Array.from({ length: 1000 }, (_, i) => i);
  const results = JSON.parse(
    bench([
      () => xs.map((x) => x * 2),
      () => {
        throw new TypeError('not today');
      },
      async () => 1,
      () => xs.slice(0, 10),
    ]),
  );
  assert.equal(results.length, 4);
  for (const index of [0, 3]) {
    assert.ok(results[index].hz > 0 && Number.isFinite(results[index].hz));
    assert.ok(results[index].rme >= 0 && Number.isFinite(results[index].rme));
    assert.ok(results[index].samples >= 5);
  }
  // Copying ten items is far faster than mapping a thousand.
  assert.ok(results[3].hz > results[0].hz);
  assert.deepEqual(results[1], { error: 'TypeError: not today' });
  assert.deepEqual(results[2], { error: 'async' });
});

test('the margin of error uses Student’s t for few samples', () => {
  const { hz, rme, samples } = summary([90, 100, 110]);
  assert.equal(hz, 100);
  assert.equal(samples, 3);
  // sd 10, standard error 10/√3, t(2) = 4.303: 24.84%.
  assert.equal(rme.toFixed(2), '24.84');
  assert.equal(summary([100, 100, 100, 100, 100]).rme, 0);
});
