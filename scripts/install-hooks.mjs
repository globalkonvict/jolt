#!/usr/bin/env node
// scripts/install-hooks.mjs — points git at .githooks so the commit-msg hook runs.
//
// Why it exists: `pnpm install` runs this as the `prepare` script. Outside a git
// checkout (for example a source ZIP) there is nothing to configure, and install
// must still succeed, so it skips with a message instead of failing.
// Talks to: git.

import { spawnSync } from 'node:child_process';

const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' });
if (inside.status !== 0 || inside.stdout.trim() !== 'true') {
  console.log('hooks: not a git checkout, skipping commit-msg hook setup');
  process.exit(0);
}
const set = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'inherit' });
process.exit(set.status ?? 1);
