#!/usr/bin/env node
// scripts/check-budgets.mjs: checks the gating budgets of BUILD_BRIEF section 3.4.
//
// Why it exists: `pnpm verify --full` must fail when a budget is exceeded. Each
// budget is checked as soon as the thing it measures exists; until then it is
// reported as not measured (never as passed).
// Talks to: cargo (the transform budget example in crates/jolt-transform).

import { spawnSync } from 'node:child_process';

const TRANSFORM_P95_MS = 5;

/**
 * Runs the transform budget example and checks its p95.
 * @returns {boolean} whether the budget is met
 */
function transformBudget() {
  const run = spawnSync(
    'cargo',
    ['run', '--release', '--quiet', '--locked', '-p', 'jolt-transform', '--example', 'budget'],
    {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  if (run.error) {
    console.log(`transform: could not run cargo: ${run.error.message}`);
    return false;
  }
  process.stdout.write(run.stderr);
  const line = run.stdout.trim().split('\n').at(-1) ?? '';
  /** @type {{ runs?: number, p95_ms?: number }} */
  let result = {};
  try {
    result = JSON.parse(line);
  } catch {
    console.log(`transform: the budget example printed no JSON result: ${line}`);
    return false;
  }
  const ok =
    run.status === 0 && typeof result.p95_ms === 'number' && result.p95_ms <= TRANSFORM_P95_MS;
  console.log(
    `transform: p95 ${result.p95_ms} ms over ${result.runs} runs, budget ${TRANSFORM_P95_MS} ms: ${ok ? 'met' : 'EXCEEDED'}`,
  );
  return ok;
}

const ok = transformBudget();
console.log('installer size: not measured, no installer is built until M2');
console.log('frontend JavaScript: not measured, no frontend is built until M2');
console.log(ok ? 'budgets: every measured budget is met' : 'budgets: FAILED');
process.exit(ok ? 0 : 1);
