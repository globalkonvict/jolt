// reference.test.ts: docs/reference/settings.md matches the registry.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { settingsMarkdown } from './reference';

// Tests run from apps/desktop (its package scripts and `pnpm verify` both do).
const REFERENCE = resolve('../../docs/reference/settings.md');

it('matches docs/reference/settings.md (`pnpm reference` rewrites it)', () => {
  if (import.meta.env.MODE === 'reference') writeFileSync(REFERENCE, settingsMarkdown());
  expect(readFileSync(REFERENCE, 'utf8')).toBe(settingsMarkdown());
});
