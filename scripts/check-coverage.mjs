#!/usr/bin/env node
// scripts/check-coverage.mjs — enforces a line-coverage floor for one crate or the frontend.
//
// Why it exists: BUILD_BRIEF section 10 sets 80% line coverage for
// jolt-transform and jolt-core, and 70% for frontend logic.
// Usage: node scripts/check-coverage.mjs <crate> <percent>
//        node scripts/check-coverage.mjs --summary <coverage-summary.json> <percent>
// Talks to: `cargo llvm-cov report`, reading the data left by the "test: rust" rows
// of scripts/verify.mjs (run those first), or the Istanbul summary Vitest writes.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Sums line coverage over the files that belong to one crate.
 * @param {{ data: { files: { filename: string, summary: { lines: { count: number, covered: number } } }[] }[] }} report
 * @param {string} crate
 */
export function crateLineCoverage(report, crate) {
  const marker = `${sep}crates${sep}${crate}${sep}src${sep}`;
  let count = 0;
  let covered = 0;
  for (const f of report.data[0].files) {
    if (!f.filename.includes(marker)) continue;
    count += f.summary.lines.count;
    covered += f.summary.lines.covered;
  }
  return { count, covered, percent: count === 0 ? null : (covered / count) * 100 };
}

/**
 * Checks an Istanbul `coverage-summary.json` (Vitest's json-summary reporter).
 * @param {string} path
 * @param {number} floor
 */
function checkSummary(path, floor) {
  if (!existsSync(path)) {
    console.error(`coverage: ${path} is missing. Run the unit tests with coverage first.`);
    process.exit(1);
  }
  const { pct, total, covered } = JSON.parse(readFileSync(path, 'utf8')).total.lines;
  const msg = `coverage: ${pct.toFixed(1)}% of ${total} lines (${covered} covered), floor ${floor}%`;
  if (pct < floor) {
    console.error(msg);
    process.exit(1);
  }
  console.log(msg);
}

function main() {
  if (process.argv[2] === '--summary') {
    checkSummary(process.argv[3] ?? '', Number(process.argv[4]));
    return;
  }
  const [crate, floorText] = process.argv.slice(2);
  const floor = Number(floorText);
  if (!crate || Number.isNaN(floor)) {
    console.error('usage: node scripts/check-coverage.mjs <crate> <percent>');
    process.exit(2);
  }
  const json = execFileSync('cargo', ['llvm-cov', 'report', '--json', '--summary-only'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const { count, covered, percent } = crateLineCoverage(JSON.parse(json), crate);
  if (percent === null) {
    // Exit 3 tells scripts/verify.mjs to show SKIPPED with this reason, not PASS.
    console.log(`${crate} has no executable lines yet, so there is nothing to measure`);
    process.exit(3);
  }
  const msg = `coverage: ${crate} ${percent.toFixed(1)}% of ${count} lines (${covered} covered), floor ${floor}%`;
  if (percent < floor) {
    console.error(msg);
    process.exit(1);
  }
  console.log(msg);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
