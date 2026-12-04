// links.test.ts: onboarding links only to pages the Rust side will open.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { INSTALL_PAGES } from './links';

it('matches INSTALL_PAGES in src-tauri/src/tools.rs', () => {
  // Tests run from apps/desktop.
  const rust = readFileSync(resolve('src-tauri/src/tools.rs'), 'utf8');
  const listed = rust.slice(
    rust.indexOf('INSTALL_PAGES'),
    rust.indexOf('];', rust.indexOf('INSTALL_PAGES')),
  );
  const urls = [...listed.matchAll(/"(https:[^"]+)"/g)].map((m) => m[1]);
  expect(urls).toEqual(INSTALL_PAGES.map((p) => p.url));
});
