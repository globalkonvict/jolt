// response.test.mjs: response previews stay readable by Jolt's Rust side however the body is cut.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBody } from '../response.mjs';

test('a body cut through an emoji leaves no lone surrogate', async () => {
  // The emoji's two halves straddle the 10,000-character cut.
  const text = `${'a'.repeat(9_999)}\u{1F600}b`;
  const body = await readBody(new Response(text, { headers: { 'content-type': 'text/plain' } }));
  assert.equal(body.state, 'text');
  assert.ok(body.value.isWellFormed());
  assert.equal(body.value.length, 10_000);
});
