// Tests for scripts/check-npm-licenses.mjs (SPDX expression policy).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flatten, isAllowed } from '../check-npm-licenses.mjs';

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

test('flatten keeps every name@version, so two licences for one name both get checked', () => {
  const entries = flatten({
    'GPL-3.0-only': [{ name: 'pkg', versions: ['1.0.0'] }],
    MIT: [{ name: 'pkg', versions: ['2.0.0', '2.1.0'] }],
  });
  assert.deepEqual(
    entries.map((e) => `${e.name}@${e.version}:${e.license}`),
    ['pkg@1.0.0:GPL-3.0-only', 'pkg@2.0.0:MIT', 'pkg@2.1.0:MIT'],
  );
  assert.equal(entries.filter((e) => !isAllowed(e.license)).length, 1);
});
