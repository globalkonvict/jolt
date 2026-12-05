#!/usr/bin/env node
// scripts/check-colours.mjs — fails if the desktop frontend or the website hard-codes a colour.
//
// Why it exists: BUILD_BRIEF section 8 and ADR 0005: colours come only from
// theme tokens (`var(--color-…)`, `var(--syntax-…)`), so a theme file can
// restyle everything and both themes keep their measured contrast. Theme JSON
// files are where colours live, so they are not scanned.
// Talks to: the files under apps/desktop/src and apps/website/src.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const FUNCTIONS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;
const HEX = /(?<![\w&-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i;
const NAMED =
  /:[^;{}]*\b(?:white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|maroon|navy|teal|olive|lime|aqua|fuchsia)\b/i;

/**
 * Lines of `text` that contain a colour literal, as `line: text`.
 * In TypeScript only string literals are looked at, so `#private` fields and
 * words like "orange" in prose do not count.
 * @param {string} text the file's contents
 * @param {'css' | 'ts'} kind how to read it
 */
export function colourLiterals(text, kind) {
  return text.split('\n').flatMap((line, i) => {
    const code = line.replace(/\/\*.*?\*\/|\/\/.*$/g, '');
    const parts = kind === 'css' ? [code] : (code.match(/(['"`])(?:\\.|(?!\1).)*\1/g) ?? []);
    const found = parts.some(
      (part) => FUNCTIONS.test(part) || HEX.test(part) || (kind === 'css' && NAMED.test(part)),
    );
    return found ? [`${i + 1}: ${line.trim()}`] : [];
  });
}

/** @param {string} dir @returns {string[]} */
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === 'fixtures' || entry.name === 'test' ? [] : files(path);
    return /\.(css|tsx?|astro)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

function main() {
  // The website shares the app's tokens (ADR 0027), so the same rule holds there.
  const scanned = ['apps/desktop/src', 'apps/website/src'].flatMap((dir) => files(join(root, dir)));
  let problems = 0;
  for (const path of scanned) {
    const found = colourLiterals(
      readFileSync(path, 'utf8'),
      /\.(css|astro)$/.test(path) ? 'css' : 'ts',
    );
    for (const hit of found) console.error(`${relative(root, path)}:${hit}`);
    problems += found.length;
  }
  if (problems > 0) {
    console.error(`colours: ${problems} hard-coded colour(s). Use a theme token, var(--color-…).`);
    process.exit(1);
  }
  console.log(`colours: ${scanned.length} files use theme tokens only`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
