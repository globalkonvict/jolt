#!/usr/bin/env node
// scripts/check-npm-licenses.mjs — fails if an npm dependency has a licence we cannot ship.
//
// Why it exists: only licences compatible with MIT distribution are allowed
// (BUILD_BRIEF section 9.3). pnpm already knows every package's licence, so
// this script only applies the policy. Talks to: `pnpm licenses list`.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** SPDX identifiers allowed anywhere, including in shipped code. */
export const ALLOWED = new Set([
  'MIT',
  'MIT-0',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  '0BSD',
  'MPL-2.0',
  'CC0-1.0',
  'BlueOak-1.0.0',
  'Unlicense',
]);

/**
 * Packages allowed despite their licence, each with the reason. An exception
 * only holds while the package is a development tool that never ships.
 */
export const DEV_ONLY_EXCEPTIONS = new Map([
  [
    'argparse',
    'PSF-2.0 is permissive; pulled in by markdownlint-cli2 (a docs lint tool) and never shipped',
  ],
]);

/**
 * True when an SPDX expression is satisfied by the allowlist. Handles OR, AND
 * and parentheses one level deep, which covers what npm packages declare.
 * @param {string} expression
 */
export function isAllowed(expression) {
  const clean = expression.replace(/[()]/g, ' ').trim();
  if (clean === '') return false;
  return clean
    .split(/\s+OR\s+/)
    .some((alt) => alt.split(/\s+AND\s+/).every((id) => ALLOWED.has(id.trim())));
}

/**
 * Runs `pnpm licenses list` and returns package name → licence expression.
 * @param {string[]} extra
 */
function listLicenses(extra) {
  const out = execFileSync('pnpm', ['licenses', 'list', '--json', ...extra], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  /** @type {Record<string, { name: string }[]>} */
  const byLicense = JSON.parse(out);
  const result = new Map();
  for (const [license, pkgs] of Object.entries(byLicense)) {
    for (const p of pkgs) result.set(p.name, license);
  }
  return result;
}

function main() {
  const all = listLicenses([]);
  const shipped = listLicenses(['--prod']);
  const problems = [];
  for (const [name, license] of all) {
    if (isAllowed(license)) continue;
    if (DEV_ONLY_EXCEPTIONS.has(name) && !shipped.has(name)) continue;
    problems.push(
      DEV_ONLY_EXCEPTIONS.has(name)
        ? `${name} (${license}) is excepted only as a dev tool but is now a production dependency`
        : `${name} has licence "${license}", which is not on the allowlist in scripts/check-npm-licenses.mjs`,
    );
  }
  for (const p of problems) console.error(`licences: ${p}`);
  if (problems.length > 0) process.exit(1);
  console.log(`licences: ${all.size} npm packages OK (${shipped.size} shipped)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
