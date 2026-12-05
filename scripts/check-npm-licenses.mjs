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
  // Fonts only (Atkinson Hyperlegible): may be bundled with software; ADR 0018.
  'OFL-1.1',
  'CC0-1.0',
  'BlueOak-1.0.0',
  'Unlicense',
]);

const LIBVIPS_REASON =
  'LGPL-3.0 libvips, used by the website build (Astro, through sharp) to resize screenshots; it never ships in the app or the website';

/**
 * Packages allowed despite their licence, each with the reason. An exception
 * only holds while the package is a development tool that never ships.
 */
/** @type {Map<string, string>} */
export const DEV_ONLY_EXCEPTIONS = new Map([
  [
    'argparse',
    'PSF-2.0 is permissive; pulled in by markdownlint-cli2 (a docs lint tool) and never shipped',
  ],
  // sharp's libvips binary for each platform CI and contributors build on (ADR 0027).
  ...[
    'darwin-arm64',
    'darwin-x64',
    'linux-arm64',
    'linux-x64',
    'linuxmusl-arm64',
    'linuxmusl-x64',
  ].map(
    (platform) =>
      /** @type {[string, string]} */ ([`@img/sharp-libvips-${platform}`, LIBVIPS_REASON]),
  ),
  // On Windows libvips is inside sharp's own platform package.
  ...['win32-arm64', 'win32-ia32', 'win32-x64'].map(
    (platform) => /** @type {[string, string]} */ ([`@img/sharp-${platform}`, LIBVIPS_REASON]),
  ),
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
 * Flattens pnpm's "licence → packages" listing into one entry per name@version.
 * A package installed at two versions can carry two different licences, so
 * entries are never merged by name.
 * @param {Record<string, { name: string, versions: string[] }[]>} byLicense
 * @returns {{ name: string, version: string, license: string }[]}
 */
export function flatten(byLicense) {
  return Object.entries(byLicense).flatMap(([license, pkgs]) =>
    pkgs.flatMap((p) => p.versions.map((version) => ({ name: p.name, version, license }))),
  );
}

/**
 * Runs `pnpm licenses list` with extra flags and returns its entries.
 * @param {string[]} extra
 */
function listLicenses(extra) {
  // --recursive: every workspace package, not only the root one.
  const out = execFileSync('pnpm', ['licenses', 'list', '--json', '--recursive', ...extra], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  return flatten(JSON.parse(out));
}

function main() {
  const all = listLicenses([]);
  const shipped = new Set(listLicenses(['--prod']).map((e) => e.name));
  const problems = [];
  for (const { name, version, license } of all) {
    if (isAllowed(license)) continue;
    if (DEV_ONLY_EXCEPTIONS.has(name) && !shipped.has(name)) continue;
    problems.push(
      DEV_ONLY_EXCEPTIONS.has(name)
        ? `${name}@${version} (${license}) is excepted only as a dev tool but is now a production dependency`
        : `${name}@${version} has licence "${license}", which is not on the allowlist in scripts/check-npm-licenses.mjs`,
    );
  }
  for (const p of problems) console.error(`licences: ${p}`);
  if (problems.length > 0) process.exit(1);
  console.log(`licences: ${all.length} npm package versions OK (${shipped.size} shipped)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
