#!/usr/bin/env node
// scripts/desktop-smoke.mjs — launches the real desktop app and checks one result.
//
// Why it exists: BUILD_BRIEF section 10's desktop smoke test. Browser-preview
// tests replay recordings; this proves the built app starts, finds a runtime,
// runs the welcome snippet and shows `"HELLO, WORLD"` beside line 3.
// It speaks the W3C WebDriver protocol to `tauri-driver` with plain `fetch`,
// so it needs no WebDriver library. `tauri-driver` exists for Linux and
// Windows only; on macOS `pnpm verify` reports this row as SKIPPED (ADR 0019).
// Talks to: `pnpm tauri build`, `tauri-driver` (cargo install tauri-driver --locked)
// and, through it, the app's webview.

import { spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const DRIVER = 'http://127.0.0.1:4444';
const EXPECTED = '"HELLO, WORLD"';
const exe = process.platform === 'win32' ? '.exe' : '';

/**
 * Sends one WebDriver command and returns its `value`.
 * @param {string} method
 * @param {string} path
 * @param {unknown} [body]
 */
async function command(method, path, body) {
  const response = await fetch(`${DRIVER}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${value?.message ?? response.status}`);
  return value;
}

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Retries `attempt` until it returns a value or `ms` passes.
 * @template T
 * @param {() => Promise<T | undefined>} attempt
 * @param {number} ms
 * @param {string} what for the error message
 */
async function waitFor(attempt, ms, what) {
  const deadline = Date.now() + ms;
  let last;
  while (Date.now() < deadline) {
    try {
      const value = await attempt();
      if (value !== undefined) return value;
    } catch (error) {
      last = error;
    }
    await sleep(250);
  }
  throw new Error(`timed out waiting for ${what}${last ? `: ${last}` : ''}`);
}

async function main() {
  const build = spawnSync(
    'pnpm',
    ['--filter', 'desktop', 'tauri', 'build', '--debug', '--no-bundle'],
    {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    },
  );
  if (build.status !== 0) throw new Error('the debug build failed');
  const application = join(root, 'target', 'debug', `jolt-desktop${exe}`);
  const driverPath = join(homedir(), '.cargo', 'bin', `tauri-driver${exe}`);
  const driver = spawn(driverPath, [], { stdio: 'inherit' });
  driver.on('error', (error) => {
    console.error(
      `could not start tauri-driver (${error.message}). Install it: cargo install tauri-driver --locked`,
    );
    process.exit(1);
  });
  /** @type {string | undefined} */
  let session;
  try {
    const capabilities = { alwaysMatch: { browserName: 'wry', 'tauri:options': { application } } };
    session = await waitFor(
      async () => (await command('POST', '/session', { capabilities })).sessionId,
      30_000,
      'a session',
    );
    const text = await waitFor(
      async () => {
        const found = await command('POST', `/session/${session}/element`, {
          using: 'css selector',
          value: '[data-line="3"]',
        });
        const id = Object.values(found)[0];
        const shown = await command('GET', `/session/${session}/element/${id}/text`);
        return shown.startsWith(EXPECTED) ? shown : undefined;
      },
      60_000,
      `${EXPECTED} beside line 3`,
    );
    console.log(`desktop smoke: the app ran the welcome snippet and line 3 shows ${text}`);
  } finally {
    if (session) await command('DELETE', `/session/${session}`).catch(() => {});
    driver.kill();
  }
}

main().catch((error) => {
  console.error(`desktop smoke: ${error.message}`);
  process.exit(1);
});
