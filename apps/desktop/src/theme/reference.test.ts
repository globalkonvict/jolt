// reference.test.ts: docs/reference/theme-tokens.md matches the built-in themes.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { themeTokensMarkdown } from './reference';

// Tests run from apps/desktop (its package scripts and `pnpm verify` both do).
const REFERENCE = resolve('../../docs/reference/theme-tokens.md');

it('matches docs/reference/theme-tokens.md (`pnpm reference` rewrites it)', () => {
  if (import.meta.env.MODE === 'reference') writeFileSync(REFERENCE, themeTokensMarkdown());
  expect(readFileSync(REFERENCE, 'utf8')).toBe(themeTokensMarkdown());
});
