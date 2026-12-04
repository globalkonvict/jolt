#!/usr/bin/env node
// scripts/sync-product.mjs — copies the product name and identifier into tauri.conf.json.
//
// Why it exists: a rename must be a one-file change (BUILD_BRIEF section 1).
// `product.json` is that file, but Tauri reads its own `tauri.conf.json` at
// compile time and cannot include another file. `pnpm dev` and
// `pnpm build:release` in apps/desktop run this script first, so editing
// product.json is enough.
// Talks to: product.json and apps/desktop/src-tauri/tauri.conf.json.
// Usage: node scripts/sync-product.mjs [--check]. With --check it changes
// nothing and fails if the two files disagree (`pnpm verify` row).

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const configPath = `${root}apps/desktop/src-tauri/tauri.conf.json`;

/**
 * Returns `config` with the product's name and identifier in every place Tauri reads them.
 * @param {{ name: string, identifier: string }} product
 * @param {any} config parsed tauri.conf.json
 */
export function synced(product, config) {
  const copy = structuredClone(config);
  copy.productName = product.name;
  copy.identifier = product.identifier;
  for (const window of copy.app?.windows ?? []) window.title = product.name;
  return copy;
}

function main() {
  const product = JSON.parse(readFileSync(`${root}product.json`, 'utf8'));
  const current = JSON.parse(readFileSync(configPath, 'utf8'));
  const wanted = synced(product, current);
  // Compared as data, not text, so Biome's formatting of the file never counts as a difference.
  if (JSON.stringify(wanted) === JSON.stringify(current)) {
    console.log('tauri.conf.json matches product.json');
    return;
  }
  if (process.argv.includes('--check')) {
    console.error(
      'apps/desktop/src-tauri/tauri.conf.json does not match product.json. Run `node scripts/sync-product.mjs`.',
    );
    process.exit(1);
  }
  writeFileSync(configPath, `${JSON.stringify(wanted, null, 2)}\n`);
  console.log('updated tauri.conf.json from product.json');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
