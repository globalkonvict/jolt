// Tests for scripts/lint-commits.mjs (Conventional Commits subject check).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkSubject, subjectOf } from '../lint-commits.mjs';

test('accepts conventional subjects with and without scope or breaking marker', () => {
  for (const s of [
    'feat: add tabs',
    'fix(core): stop orphan runners',
    'refactor(cli)!: rename flag',
  ]) {
    assert.equal(checkSubject(s), null, s);
  }
});

test('rejects unknown types, missing space, capitalised type and long subjects', () => {
  for (const s of [
    'update stuff',
    'feat:no space',
    'Feat: capital',
    'feature: wrong type',
    `feat: ${'x'.repeat(100)}`,
  ]) {
    assert.notEqual(checkSubject(s), null, s);
  }
});

test('subjectOf skips comment lines and blank lines', () => {
  assert.equal(
    subjectOf('# Please enter a message\n\nfix: real subject\n\nbody'),
    'fix: real subject',
  );
});
