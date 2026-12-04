// Tests for scripts/check-npm-licenses.mjs (SPDX expression policy).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowed } from '../check-npm-licenses.mjs';

test('plain allowed identifiers pass and copyleft ones fail', () => {
  assert.equal(isAllowed('MIT'), true);
  assert.equal(isAllowed('GPL-3.0-only'), false);
  assert.equal(isAllowed(''), false);
});

test('OR needs one allowed side, AND needs every side', () => {
  assert.equal(isAllowed('(MIT OR GPL-3.0-only)'), true);
  assert.equal(isAllowed('MIT AND GPL-3.0-only'), false);
  assert.equal(isAllowed('(MIT AND Apache-2.0)'), true);
});
