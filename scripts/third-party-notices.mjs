#!/usr/bin/env node
// scripts/third-party-notices.mjs — writes THIRD_PARTY_NOTICES.md from the dependency lists.
//
// Why it exists: the MIT, Apache and OFL licences of the code we ship ask for
// their notices to travel with it (BUILD_BRIEF section 11). The list comes from
// the tools that already know it, so it cannot drift: `pnpm licenses list
// --prod` for the window's npm packages, and `cargo metadata` for the crates the
// desktop app and the `jolt` command are built from. Files copied into the
// repository (`VENDORED`) keep their licence files beside them. Each one's own
// licence files are copied in; identical texts are printed once.
// Talks to: pnpm, cargo, and the packages' folders (node_modules and Cargo's
// source cache). Usage: node scripts/third-party-notices.mjs [--check]

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'THIRD_PARTY_NOTICES.md';
/** The binaries we ship; everything they need at run time is listed. */
const RUST_ROOTS = ['jolt-desktop', 'jolt-cli'];
const LICENSE_FILE = /^(licen[cs]e|copying|notice|unlicense)([-._].*)?$/i;
/** Files copied into the repository rather than installed, with the folder holding their licences. */
const VENDORED = [
  {
    name: 'Symbols Nerd Font Mono (Nerd Fonts)',
    version: '3.5.1',
    license: 'MIT; each icon set under its own licence, listed in its NOTICE',
    folder: 'apps/desktop/src/fonts/symbols-nerd-font',
  },
];

/** @typedef {{ name: string, version: string, license: string, folder: string | undefined }} Pkg */
/** @typedef {{ kind: string | null }} DepKind */
/**
 * The parts of `cargo metadata` this script reads.
 * @typedef {{
 *   packages: { id: string, name: string, version: string, license?: string | null,
 *     license_file?: string | null, manifest_path: string }[],
 *   workspace_members: string[],
 *   resolve: { nodes: { id: string, deps: { pkg: string, dep_kinds: DepKind[] }[] }[] },
 * }} Metadata
 */

/**
 * Runs a command and returns what it printed.
 * @param {string} command
 * @param {string[]} args
 */
function run(command, args) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    shell: process.platform === 'win32',
  });
}

/**
 * The licence files in a package folder, read and tidied (LF endings, no trailing spaces).
 * @param {string | undefined} folder
 * @returns {string[]}
 */
export function licenseTexts(folder) {
  if (!folder) return [];
  /** @type {string[]} */
  let names = [];
  try {
    names = readdirSync(folder).filter((name) => LICENSE_FILE.test(name));
  } catch {
    return [];
  }
  return names.sort().map((name) =>
    readFileSync(join(folder, name), 'utf8')
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/\s+$/, '').replace(/\t/g, '    '))
      .join('\n')
      .trim(),
  );
}

/**
 * npm packages shipped in the window, with their folders.
 * @returns {Pkg[]}
 */
function npmPackages() {
  /** @type {Record<string, { name: string, versions: string[], paths?: string[] }[]>} */
  const byLicense = JSON.parse(
    run('pnpm', ['licenses', 'list', '--json', '--prod', '--filter', 'desktop']),
  );
  return Object.entries(byLicense).flatMap(([license, pkgs]) =>
    pkgs.flatMap((p) =>
      p.versions.map((version, i) => ({
        name: p.name,
        version,
        license,
        folder: p.paths?.[i] ?? p.paths?.[0],
      })),
    ),
  );
}

/**
 * Crates reachable from `roots` through normal (not dev or build) dependencies.
 * Our own workspace crates are left out.
 * @param {Metadata} metadata the output of `cargo metadata`
 * @param {string[]} roots package names
 * @returns {Pkg[]}
 */
export function shippedCrates(metadata, roots) {
  const byId = new Map(metadata.packages.map((p) => [p.id, p]));
  const nodes = new Map(metadata.resolve.nodes.map((n) => [n.id, n]));
  const members = new Set(metadata.workspace_members);
  const queue = metadata.packages.filter((p) => roots.includes(p.name)).map((p) => p.id);
  const seen = new Set(queue);
  while (queue.length > 0) {
    for (const dep of nodes.get(queue.pop() ?? '')?.deps ?? []) {
      const normal = dep.dep_kinds.some((k) => k.kind === null);
      if (normal && !seen.has(dep.pkg)) {
        seen.add(dep.pkg);
        queue.push(dep.pkg);
      }
    }
  }
  return [...seen]
    .filter((id) => !members.has(id))
    .flatMap((id) => byId.get(id) ?? [])
    .map((p) => ({
      name: p.name,
      version: p.version,
      license: p.license ?? (p.license_file ? `see ${p.license_file}` : 'not stated'),
      folder: dirname(p.manifest_path),
    }));
}

/** @param {Pkg} a @param {Pkg} b */
const byName = (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version);

/**
 * The whole notices file.
 * @param {Pkg[]} npm
 * @param {Pkg[]} crates
 * @param {Pkg[]} [vendored] files copied into the repository
 */
export function render(npm, crates, vendored = []) {
  /** @type {Map<string, string[]>} */
  const texts = new Map();
  /** @type {Pkg[]} */
  const missing = [];
  for (const pkg of [...npm, ...crates, ...vendored]) {
    const found = licenseTexts(pkg.folder);
    if (found.length === 0) missing.push(pkg);
    for (const text of found) {
      const users = texts.get(text) ?? [];
      users.push(`${pkg.name} ${pkg.version}`);
      texts.set(text, users);
    }
  }
  /** @param {Pkg[]} rows @param {string} head */
  const table = (rows, head) => [
    `| ${head} | Version | Licence |`,
    '| --- | --- | --- |',
    ...rows.map((p) => `| \`${p.name}\` | ${p.version} | ${p.license} |`),
  ];
  const lines = [
    '# Third-party notices',
    '',
    'Jolt includes the open-source software listed here. Each one keeps its own licence, printed in full below.',
    '',
    'This file is generated by `node scripts/third-party-notices.mjs`; do not edit it by hand. `pnpm verify` fails when it is out of date.',
    '',
    `## npm packages in the desktop app's window (${npm.length})`,
    '',
    ...table(npm, 'Package'),
    '',
    `## Rust crates in the desktop app and the \`jolt\` command (${crates.length})`,
    '',
    'Every platform is listed, so some crates are used only on Windows, macOS or Linux.',
    '',
    ...table(crates, 'Crate'),
    '',
  ];
  if (vendored.length > 0) {
    lines.push(
      `## Files copied into the desktop app (${vendored.length})`,
      '',
      ...table(vendored, 'Files'),
      '',
    );
  }
  if (missing.length > 0) {
    lines.push(
      '## Packages without a licence file',
      '',
      'These packages state their licence in their manifest but ship no licence file to copy.',
      '',
      ...missing.map((p) => `- \`${p.name}\` ${p.version}: ${p.license}`),
      '',
    );
  }
  lines.push('## Licence texts', '');
  const entries = [...texts.entries()].sort((a, b) => a[1][0].localeCompare(b[1][0]));
  for (const [index, [text, users]] of entries.entries()) {
    // Numbered: a package with two licence files (MIT and Apache) heads two texts.
    const more = users.length > 1 ? ` and ${users.length - 1} more` : '';
    lines.push(`### ${index + 1}. ${users[0]}${more}`, '');
    if (users.length > 1) lines.push(`Used by ${users.join(', ')}.`, '');
    // Longer than any run of tildes in the text, so no licence can end the block early.
    const fence = '~'.repeat(Math.max(3, ...(text.match(/~+/g) ?? []).map((t) => t.length + 1)));
    lines.push(`${fence}text`, text, fence, '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

function main() {
  const metadata = JSON.parse(run('cargo', ['metadata', '--format-version', '1', '--locked']));
  const text = render(
    npmPackages().sort(byName),
    shippedCrates(metadata, RUST_ROOTS).sort(byName),
    VENDORED,
  );
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(OUT, 'utf8');
    } catch {}
    if (current !== text) {
      console.error(
        `${OUT} is out of date. Run \`node scripts/third-party-notices.mjs\` and commit it.`,
      );
      process.exit(1);
    }
    console.log(`${OUT} is up to date`);
    return;
  }
  writeFileSync(OUT, text);
  console.log(`wrote ${OUT}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
