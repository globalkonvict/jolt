// Tests for scripts/check-coverage.mjs (per-crate line coverage from llvm-cov JSON).
import assert from 'node:assert/strict';
import { sep } from 'node:path';
import { test } from 'node:test';
import { crateLineCoverage } from '../check-coverage.mjs';

/** @param {string} crate @param {number} count @param {number} covered */
const file = (crate, count, covered) => ({
  filename: ['', 'repo', 'crates', crate, 'src', 'lib.rs'].join(sep),
  summary: { lines: { count, covered } },
});

test('sums only the files of the requested crate', () => {
  const report = {
    data: [
      { files: [file('jolt-core', 10, 9), file('jolt-cli', 10, 0), file('jolt-core', 10, 7)] },
    ],
  };
  assert.deepEqual(crateLineCoverage(report, 'jolt-core'), { count: 20, covered: 16, percent: 80 });
});

test('reports null percent for a crate without executable lines', () => {
  assert.equal(crateLineCoverage({ data: [{ files: [] }] }, 'jolt-transform').percent, null);
});
