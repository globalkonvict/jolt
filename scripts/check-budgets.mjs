#!/usr/bin/env node
// scripts/check-budgets.mjs: checks the gating budgets of BUILD_BRIEF section 3.4.
//
// Why it exists: `pnpm verify --full` must fail when a budget is exceeded. Each
// budget is checked as soon as the thing it measures exists; until then it is
// reported as not measured (never as passed).
// Talks to: cargo (the transform budget example in crates/jolt-transform), the
// desktop frontend build (apps/desktop/dist) and the host installer
// (target/release/bundle, made by the "full: host release build" row).
// `scripts/measure.mjs` reuses the measure* functions, so both report the same numbers.

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const TRANSFORM_P95_MS = 5;
const MB = 1024 * 1024;
/** Initial-load JavaScript, uncompressed. */
const FRONTEND_JS_BYTES = 1.5 * MB;
const INSTALLER_TARGET_BYTES = 15 * MB;
const INSTALLER_LIMIT_BYTES = 25 * MB;
/** Installer formats Tauri makes, by folder under target/release/bundle. */
const INSTALLERS = {
  dmg: '.dmg',
  msi: '.msi',
  nsis: '.exe',
  appimage: '.AppImage',
  deb: '.deb',
  rpm: '.rpm',
};

/**
 * Runs the transform budget example and checks its p95.
 * @returns {boolean} whether the budget is met
 */
/**
 * Measures the transform of the 200-line reference snippet with the release build.
 * @returns {{ p95Ms: number, runs: number } | { error: string }}
 */
export function measureTransform() {
  const run = spawnSync(
    'cargo',
    ['run', '--release', '--quiet', '--locked', '-p', 'jolt-transform', '--example', 'budget'],
    { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
  if (run.error) return { error: `could not run cargo: ${run.error.message}` };
  process.stdout.write(run.stderr);
  const line = run.stdout.trim().split('\n').at(-1) ?? '';
  /** @type {{ runs?: number, p95_ms?: number }} */
  let result = {};
  try {
    result = JSON.parse(line);
  } catch {
    return { error: `the budget example printed no JSON result: ${line}` };
  }
  if (run.status !== 0 || typeof result.p95_ms !== 'number' || typeof result.runs !== 'number') {
    return { error: `the budget example failed: ${line}` };
  }
  return { p95Ms: result.p95_ms, runs: result.runs };
}

function transformBudget() {
  const result = measureTransform();
  if ('error' in result) {
    console.log(`transform: ${result.error}`);
    return false;
  }
  const ok = result.p95Ms <= TRANSFORM_P95_MS;
  console.log(
    `transform: p95 ${result.p95Ms} ms over ${result.runs} runs, budget ${TRANSFORM_P95_MS} ms: ${ok ? 'met' : 'EXCEEDED'}`,
  );
  return ok;
}

/**
 * Files loaded at start-up: the entry chunk and, recursively, its static imports.
 * Dynamic imports (the browser-preview recordings, for example) are not part of it.
 * @param {Record<string, { file: string, isEntry?: boolean, imports?: string[] }>} manifest Vite's build manifest
 * @returns {string[]} output file names
 */
export function initialFiles(manifest) {
  const seen = new Set();
  const visit = (/** @type {string} */ key) => {
    if (seen.has(key)) return;
    seen.add(key);
    for (const next of manifest[key]?.imports ?? []) visit(next);
  };
  for (const [key, chunk] of Object.entries(manifest)) if (chunk.isEntry) visit(key);
  return [...seen].map((key) => manifest[key].file).filter((file) => file.endsWith('.js'));
}

/**
 * Builds the frontend and measures the JavaScript it loads at start-up, uncompressed.
 * @returns {{ bytes: number } | { error: string }}
 */
export function measureFrontend() {
  const app = join(root, 'apps/desktop');
  const build = spawnSync('pnpm', ['run', 'build'], {
    cwd: app,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (build.status !== 0) return { error: `the build failed:\n${build.stdout}${build.stderr}` };
  const manifest = JSON.parse(readFileSync(join(app, 'dist/.vite/manifest.json'), 'utf8'));
  const bytes = initialFiles(manifest).reduce(
    (sum, file) => sum + statSync(join(app, 'dist', file)).size,
    0,
  );
  return { bytes };
}

/** @returns {boolean} whether the initial-load JavaScript fits */
function frontendBudget() {
  const result = measureFrontend();
  if ('error' in result) {
    console.log(`frontend: ${result.error}`);
    return false;
  }
  const ok = result.bytes <= FRONTEND_JS_BYTES;
  console.log(
    `frontend JavaScript: ${(result.bytes / MB).toFixed(2)} MB at start-up, budget ${FRONTEND_JS_BYTES / MB} MB: ${ok ? 'met' : 'EXCEEDED'}`,
  );
  return ok;
}

/**
 * Where the release build puts the host installers. A build for another target
 * (`--target`, as the release workflow does) puts them under target/<target>/,
 * so JOLT_BUNDLE_DIR can point there.
 */
export const BUNDLE = process.env.JOLT_BUNDLE_DIR ?? join(root, 'target/release/bundle');

/**
 * The host installers the release build made, with their sizes.
 * @returns {{ name: string, bytes: number }[]} names relative to the bundle folder
 */
export function measureInstallers() {
  return Object.entries(INSTALLERS).flatMap(([folder, ext]) => {
    const dir = join(BUNDLE, folder);
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => f.endsWith(ext))
          .map((f) => ({ name: `${folder}/${f}`, bytes: statSync(join(dir, f)).size }))
      : [];
  });
}

/** @returns {boolean} whether every host installer fits the hard limit */
function installerBudget() {
  const found = measureInstallers();
  if (found.length === 0) {
    console.log(`installer: none in ${BUNDLE}. Run \`pnpm --filter desktop build:release\` first.`);
    return false;
  }
  return found.every(({ name, bytes }) => {
    const ok = bytes <= INSTALLER_LIMIT_BYTES;
    const target =
      bytes <= INSTALLER_TARGET_BYTES ? 'within the 15 MB target' : 'over the 15 MB target';
    console.log(
      `installer: ${name} ${(bytes / MB).toFixed(1)} MB, ${target}, limit 25 MB: ${ok ? 'met' : 'EXCEEDED'}`,
    );
    return ok;
  });
}

function main() {
  // Every budget is checked, so one failure does not hide another.
  const results = [transformBudget(), frontendBudget(), installerBudget()];
  const ok = results.every(Boolean);
  console.log(ok ? 'budgets: every budget is met' : 'budgets: FAILED');
  process.exit(ok ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
