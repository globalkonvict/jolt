// registry.test.ts: commands have one title and unclashing shortcuts, and the
// generated shortcuts reference is up to date.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { shortcutsMarkdown } from './reference';
import { COMMAND_IDS } from './registry';
import { keysOf } from './useCommands';

// Tests run from apps/desktop (its package scripts and `pnpm verify` both do).
const REFERENCE = resolve('../../docs/reference/shortcuts.md');

describe('command registry', () => {
  it('gives each shortcut to one command and each command a title', () => {
    const all = COMMAND_IDS.flatMap((id) => keysOf(id).map((key) => key.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
    for (const id of COMMAND_IDS) expect(strings.commands[id]).toBeTruthy();
  });

  it('matches docs/reference/shortcuts.md (`pnpm reference` rewrites it)', () => {
    if (import.meta.env.MODE === 'reference') writeFileSync(REFERENCE, shortcutsMarkdown());
    expect(readFileSync(REFERENCE, 'utf8')).toBe(shortcutsMarkdown());
  });
});
