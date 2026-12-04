#!/usr/bin/env node
// scripts/check-generated.mjs — fails if generated files differ from what is committed.
//
// Why it exists: protocol types are defined once in Rust and generated for
// TypeScript (BUILD_BRIEF section 4.1). The rust test rows of `pnpm verify`
// regenerate them; any change or new file here means the committed copy is stale.
// Talks to: git. Usage: node scripts/check-generated.mjs <path> [<path> ...]

import { execFileSync } from 'node:child_process';

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error('usage: node scripts/check-generated.mjs <path> [<path> ...]');
  process.exit(2);
}
const status = execFileSync('git', ['status', '--porcelain', '--', ...paths], { encoding: 'utf8' });
if (status.trim() !== '') {
  console.error(`generated files are out of date:\n${status}`);
  console.error('Run `cargo test -p jolt-core` and commit the regenerated files.');
  process.exit(1);
}
console.log(`generated files up to date: ${paths.join(', ')}`);
