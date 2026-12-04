#!/usr/bin/env node
// scripts/check-budgets.mjs: checks the gating budgets of BUILD_BRIEF section 3.4.
//
// Why it exists: `pnpm verify --full` must fail when a budget is exceeded. Each
// budget is checked as soon as the thing it measures exists; until then it is
// reported as not measured (never as passed).
// Talks to: cargo (the transform budget example in crates/jolt-transform), the
// desktop frontend build (apps/desktop/dist) and the host installer
// (target/release/bundle, made by the "full: host release build" row).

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

/** @returns {boolean} whether the initial-load JavaScript fits */
function frontendBudget() {
  const app = join(root, 'apps/desktop');
  const build = spawnSync('pnpm', ['run', 'build'], {
    cwd: app,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (build.status !== 0) {
    console.log(`frontend: the build failed:\n${build.stdout}${build.stderr}`);
    return false;
  }
  const manifest = JSON.parse(readFileSync(join(app, 'dist/.vite/manifest.json'), 'utf8'));
  const bytes = initialFiles(manifest).reduce(
    (sum, file) => sum + statSync(join(app, 'dist', file)).size,
    0,
  );
  const ok = bytes <= FRONTEND_JS_BYTES;
  console.log(
    `frontend JavaScript: ${(bytes / MB).toFixed(2)} MB at start-up, budget ${FRONTEND_JS_BYTES / MB} MB: ${ok ? 'met' : 'EXCEEDED'}`,
  );
  return ok;
}

/** @returns {boolean} whether every host installer fits the hard limit */
function installerBudget() {
  const bundle = join(root, 'target/release/bundle');
  const found = Object.entries(INSTALLERS).flatMap(([folder, ext]) => {
    const dir = join(bundle, folder);
    return existsSync(dir)
      ? readdirSync(dir)
          .filter((f) => f.endsWith(ext))
          .map((f) => join(dir, f))
      : [];
  });
  if (found.length === 0) {
    console.log(`installer: none in ${bundle}. Run \`pnpm --filter desktop build:release\` first.`);
    return false;
  }
  return found.every((path) => {
    const size = statSync(path).size;
    const ok = size <= INSTALLER_LIMIT_BYTES;
    const target =
      size <= INSTALLER_TARGET_BYTES ? 'within the 15 MB target' : 'over the 15 MB target';
    console.log(
      `installer: ${path.slice(bundle.length + 1)} ${(size / MB).toFixed(1)} MB, ${target}, limit 25 MB: ${ok ? 'met' : 'EXCEEDED'}`,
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
