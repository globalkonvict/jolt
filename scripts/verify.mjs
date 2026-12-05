#!/usr/bin/env node
// scripts/verify.mjs — runs every repository check and prints one summary table.
//
// Why it exists: `pnpm verify` is the single gate that keeps `main` green
// (BUILD_BRIEF section 10). `pnpm verify --full` adds release-level checks.
// Talks to: cargo, pnpm, node and the helper scripts next to this file.
// Each check's full output is written to target/verify/<check>.log.
//
// Rules for adding a check: a check either runs and reports PASS/FAIL, or
// reports SKIPPED with a reason a reader can act on. A missing required tool
// is a FAIL with an install hint, never a silent pass. A check marked
// `mayBeNotApplicable` may exit with code 3 to say "nothing to check yet"; its
// last output line becomes the SKIPPED reason. Only our own scripts opt in,
// because other tools use code 3 for real errors (actionlint does).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const logDir = join(root, 'target', 'verify');
/** Exit code a check command uses to say "nothing to check yet". */
const NOT_APPLICABLE = 3;

/**
 * @typedef {object} Check
 * @property {string} name  Row label in the summary table.
 * @property {string} cmd   Shell command, run from the repository root.
 * @property {Record<string, string>} [env]  Extra environment variables.
 * @property {{ probe: string, hint: string }} [requires]  Tool that must exist.
 * @property {() => string | false} [skip]  Returns a reason to skip, or false.
 * @property {boolean} [fullOnly]  Only runs under `--full`.
 * @property {boolean} [mayBeNotApplicable]  Exit code 3 means SKIPPED, not FAIL.
 */

/** Workspace package folders, read from the globs in pnpm-workspace.yaml. */
function workspacePackages() {
  return ['apps', 'packages'].flatMap((dir) => {
    const base = join(root, dir);
    if (!existsSync(base)) return [];
    return readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(base, d.name, 'package.json')))
      .map((d) => join(base, d.name));
  });
}

/**
 * Skip reason for a `pnpm -r run <script>` row when no package defines it.
 * @param {string} script
 */
function noPackageDefines(script) {
  return () => {
    const found = workspacePackages().some((dir) => {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
      return Boolean(pkg.scripts?.[script]);
    });
    return found ? false : `no workspace package defines a "${script}" script yet`;
  };
}

/** True when any crate has a tests/ folder (Cargo integration tests). */
function hasRustIntegrationTests() {
  const crates = join(root, 'crates');
  return readdirSync(crates).some((c) => existsSync(join(crates, c, 'tests')));
}

const LLVM_COV = {
  probe: 'cargo llvm-cov --version',
  hint: 'install it: cargo install --locked cargo-llvm-cov (or brew install cargo-llvm-cov)',
};

/** @type {Check[]} */
const checks = [
  { name: 'format: rust', cmd: 'cargo fmt --all --check' },
  { name: 'format: js/ts/json', cmd: 'pnpm exec biome format .' },
  {
    name: 'lint: rust (clippy)',
    cmd: 'cargo clippy --workspace --all-targets --locked -- -D warnings',
  },
  { name: 'lint: js/ts (biome)', cmd: 'pnpm exec biome lint --error-on-warnings .' },
  { name: 'lint: commit messages', cmd: 'node scripts/lint-commits.mjs' },
  { name: 'lint: no hard-coded colours', cmd: 'node scripts/check-colours.mjs' },
  {
    name: 'lint: CI workflows',
    cmd: 'actionlint',
    requires: { probe: 'actionlint -version', hint: 'install it: brew install actionlint' },
  },
  { name: 'typecheck: scripts', cmd: 'pnpm run typecheck' },
  {
    name: 'typecheck: packages',
    cmd: 'pnpm -r --if-present run typecheck',
    skip: noPackageDefines('typecheck'),
  },
  {
    name: 'test: rust unit',
    // Tests run under coverage instrumentation so the coverage rows reuse this run.
    cmd: 'cargo llvm-cov clean --workspace && cargo llvm-cov --no-report --workspace --lib --bins --locked',
    requires: LLVM_COV,
  },
  {
    name: 'test: rust integration',
    cmd: 'cargo llvm-cov --no-report --workspace --test "*" --locked',
    requires: LLVM_COV,
    skip: () => !hasRustIntegrationTests() && 'no crate has a tests/ folder yet',
  },
  {
    name: 'test: conformance (node)',
    cmd: 'node scripts/run-runtime-tests.mjs node',
    requires: LLVM_COV,
    mayBeNotApplicable: true,
  },
  {
    name: 'test: conformance (bun)',
    cmd: 'node scripts/run-runtime-tests.mjs bun',
    requires: LLVM_COV,
    mayBeNotApplicable: true,
  },
  {
    name: 'test: conformance (deno)',
    cmd: 'node scripts/run-runtime-tests.mjs deno',
    requires: LLVM_COV,
    mayBeNotApplicable: true,
  },
  { name: 'contracts: product name synced', cmd: 'node scripts/sync-product.mjs --check' },
  {
    name: 'contracts: generated types up to date',
    // The rust test rows regenerate packages/protocol via ts-rs; a diff means
    // someone changed the Rust types without committing the generated file.
    cmd: 'node scripts/check-generated.mjs packages/protocol/src',
  },
  {
    name: 'contracts: third-party notices up to date',
    // Lists every shipped package with its licence; a changed dependency needs a regenerated file.
    cmd: 'node scripts/third-party-notices.mjs --check',
  },
  { name: 'test: scripts', cmd: 'pnpm run test' },
  { name: 'test: js unit', cmd: 'pnpm -r --if-present run test', skip: noPackageDefines('test') },
  {
    name: 'coverage: desktop frontend >= 70%',
    // Vitest wrote this summary in the "test: js unit" row.
    cmd: 'node scripts/check-coverage.mjs --summary apps/desktop/coverage/coverage-summary.json 70',
  },
  { name: 'test: web e2e', cmd: 'pnpm -r --if-present run e2e', skip: noPackageDefines('e2e') },
  {
    name: 'test: desktop smoke',
    cmd: 'pnpm -r --if-present run smoke',
    skip: () =>
      process.platform === 'darwin'
        ? 'macOS has no tauri-driver; the embedded driver needs prerelease crates (ADR 0019)'
        : noPackageDefines('smoke')(),
  },
  {
    name: 'coverage: jolt-transform >= 80%',
    cmd: 'node scripts/check-coverage.mjs jolt-transform 80',
    requires: LLVM_COV,
    mayBeNotApplicable: true,
  },
  {
    name: 'coverage: jolt-core >= 80%',
    cmd: 'node scripts/check-coverage.mjs jolt-core 80',
    requires: LLVM_COV,
    mayBeNotApplicable: true,
  },
  { name: 'docs: markdown lint', cmd: 'pnpm exec markdownlint-cli2' },
  { name: 'docs: links', cmd: 'node scripts/check-links.mjs' },
  {
    name: 'docs: rustdoc (missing docs = error)',
    cmd: 'cargo doc --workspace --no-deps --locked',
    env: { RUSTDOCFLAGS: '-D warnings' },
  },
  { name: 'docs: typedoc', cmd: 'pnpm -r --if-present run docs', skip: noPackageDefines('docs') },
  {
    name: 'licences: rust (cargo deny)',
    cmd: 'cargo deny --log-level error check licenses bans sources',
    requires: { probe: 'cargo deny --version', hint: 'install it: brew install cargo-deny' },
  },
  { name: 'licences: npm', cmd: 'node scripts/check-npm-licenses.mjs' },
  {
    name: 'full: host release build',
    cmd: 'pnpm -r --if-present run build:release',
    fullOnly: true,
    skip: noPackageDefines('build:release'),
  },
  {
    // The updater is off by default, so the normal clippy row never compiles it (ADR 0029).
    name: 'full: updater scaffold compiles',
    cmd: 'cargo clippy -p jolt-desktop --all-targets --locked --features updater -- -D warnings',
    fullOnly: true,
  },
  {
    name: 'full: budgets',
    cmd: 'node scripts/check-budgets.mjs',
    fullOnly: true,
    skip: () =>
      !existsSync(join(root, 'scripts', 'check-budgets.mjs')) && 'budget script lands with M1',
  },
  {
    name: 'full: website build',
    cmd: 'pnpm --filter website run build',
    fullOnly: true,
    skip: () => !existsSync(join(root, 'apps', 'website', 'package.json')) && 'website lands in M7',
  },
  {
    name: 'full: website e2e (axe, no JS, demo)',
    cmd: 'pnpm --filter website run e2e:site',
    fullOnly: true,
    skip: noPackageDefines('e2e:site'),
  },
  {
    name: 'full: lighthouse',
    cmd: 'pnpm --filter website run lighthouse',
    fullOnly: true,
    skip: noPackageDefines('lighthouse'),
  },
];

/**
 * Runs a shell command from the repository root.
 * @param {string} cmd
 * @param {Record<string, string>} [env]
 */
function sh(cmd, env = {}) {
  const res = spawnSync(cmd, {
    cwd: root,
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, ...env, FORCE_COLOR: '0' },
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    status: res.status,
    ok: res.status === 0,
    output: `${res.stdout ?? ''}${res.stderr ?? ''}`,
  };
}

/**
 * Runs one check and returns its table row.
 * @param {Check} check
 */
function runCheck(check) {
  const started = Date.now();
  const reason = check.skip?.();
  if (reason) return { name: check.name, result: 'SKIPPED', secs: 0, detail: reason };
  if (check.requires && !sh(check.requires.probe).ok) {
    return {
      name: check.name,
      result: 'FAIL',
      secs: 0,
      detail: `tool missing — ${check.requires.hint}`,
    };
  }
  process.stdout.write(`… ${check.name}\n`);
  const { ok, status, output } = sh(check.cmd, check.env);
  const logFile = join(logDir, `${check.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.log`);
  writeFileSync(logFile, `$ ${check.cmd}\n${output}`);
  const secs = (Date.now() - started) / 1000;
  const summary = output.trim().split('\n').filter(Boolean).at(-1) ?? '';
  if (check.mayBeNotApplicable && status === NOT_APPLICABLE)
    return { name: check.name, result: 'SKIPPED', secs, detail: summary };
  if (!ok) {
    const tail = output.trimEnd().split('\n').slice(-40).join('\n');
    process.stdout.write(`\n✗ ${check.name} failed. Last lines of ${logFile}:\n${tail}\n\n`);
  }
  return {
    name: check.name,
    result: ok ? 'PASS' : 'FAIL',
    secs,
    detail: ok ? summary.slice(0, 70) : `see ${logFile.slice(root.length)}`,
  };
}

/** @param {{ name: string, result: string, secs: number, detail: string }[]} rows */
function printTable(rows) {
  const w = Math.max(...rows.map((r) => r.name.length), 5);
  const line = `${'-'.repeat(w)}  -------  ------  ${'-'.repeat(40)}`;
  console.log(`\n${'Check'.padEnd(w)}  Result   Time    Detail\n${line}`);
  for (const r of rows) {
    const time = r.result === 'SKIPPED' ? '-' : `${r.secs.toFixed(1)}s`;
    console.log(`${r.name.padEnd(w)}  ${r.result.padEnd(7)}  ${time.padEnd(6)}  ${r.detail}`);
  }
  console.log(line);
}

function main() {
  const full = process.argv.includes('--full');
  mkdirSync(logDir, { recursive: true });
  const rows = checks.filter((c) => full || !c.fullOnly).map(runCheck);
  printTable(rows);
  const failed = rows.filter((r) => r.result === 'FAIL').length;
  const skipped = rows.filter((r) => r.result === 'SKIPPED').length;
  console.log(
    `${rows.length} checks: ${rows.length - failed - skipped} passed, ${failed} failed, ${skipped} skipped`,
  );
  console.log(failed === 0 ? 'VERIFY: PASS' : 'VERIFY: FAIL');
  process.exitCode = failed === 0 ? 0 : 1;
}

main();
