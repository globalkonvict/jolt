#!/usr/bin/env node
// scripts/run-runtime-tests.mjs: runs the runtime conformance tests on one runtime.
//
// Why it exists: BUILD_BRIEF section 10 wants the same suite on Node.js, Bun and
// Deno, each visible in the verify table, and a missing runtime must show as
// SKIPPED, never as a silent pass. Node.js is required, so the tests fail without it.
// Talks to: cargo (through cargo-llvm-cov, which reuses the instrumented build of
// the other test rows and adds to the coverage figures).
// Usage: node scripts/run-runtime-tests.mjs <node|bun|deno>. Exit code 3 means
// the runtime is not installed.

import { spawnSync } from 'node:child_process';

const RUNTIMES = ['node', 'bun', 'deno'];
const id = process.argv[2] ?? '';
if (!RUNTIMES.includes(id)) {
  console.error(`usage: node scripts/run-runtime-tests.mjs <${RUNTIMES.join('|')}>`);
  process.exit(2);
}

/** The suites that run real code on a runtime: [package, test target]. */
const SUITES = [
  ['jolt-core', 'conformance'],
  ['jolt-cli', 'cli'],
];

let skipped = false;
for (const [pkg, target] of SUITES) {
  const args = [
    'llvm-cov',
    '--no-report',
    '-p',
    pkg,
    '--test',
    target,
    '--locked',
    '--',
    '--nocapture',
  ];
  const result = spawnSync('cargo', args, {
    env: { ...process.env, JOLT_TEST_RUNTIME: id },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    console.error(`could not run cargo: ${result.error.message}`);
    process.exit(1);
  }
  const output = `${result.stdout}${result.stderr}`;
  process.stdout.write(output);
  if (result.status !== 0) process.exit(result.status ?? 1);
  skipped ||= output.includes(`SKIPPED ${id}: not installed`);
}
if (skipped) {
  console.log(`${id} is not installed, so its conformance tests did not run`);
  process.exit(3);
}
console.log(`${id}: conformance suites passed`);
