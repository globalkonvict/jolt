// sync-docs.test.mjs: repository Markdown becomes website pages with working links.

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { pageUrl, plainSummary, rewriteLink, rewriteLinks, SYNCED, toPage } from './sync-docs.mjs';

const REPO = 'https://example.test/jolt';

describe('sync-docs', () => {
  it('lists only files that exist', () => {
    const repo = fileURLToPath(new URL('../../../', import.meta.url));
    for (const { from } of SYNCED) expect(existsSync(`${repo}${from}`), from).toBe(true);
  });

  it('gives each content file its website address', () => {
    expect(pageUrl('changelog.md')).toBe('/changelog/');
    expect(pageUrl('docs/settings.md')).toBe('/docs/settings/');
    expect(pageUrl('contribute/index.md')).toBe('/contribute/');
  });

  it('points links at synced pages on the site and at the repository otherwise', () => {
    const from = 'docs/how-to/add-a-theme.md';
    expect(rewriteLink('add-a-setting.md#steps', from, REPO)).toBe(
      '/contribute/add-a-setting/#steps',
    );
    expect(rewriteLink('../reference/settings.md', from, REPO)).toBe('/docs/settings/');
    expect(rewriteLink('../../apps/desktop/src/theme/dark.json', from, REPO)).toBe(
      `${REPO}/blob/main/apps/desktop/src/theme/dark.json`,
    );
    expect(rewriteLink('https://tauri.app', from, REPO)).toBe('https://tauri.app');
    expect(rewriteLink('#steps', from, REPO)).toBe('#steps');
  });

  it('leaves links inside code alone', () => {
    const markdown = 'See [a](a.md) and `[b](b.md)`.\n\n```md\n[c](c.md)\n```\n\n[d]: d.md\n';
    expect(rewriteLinks(markdown, (link) => `X${link}`)).toBe(
      'See [a](Xa.md) and `[b](b.md)`.\n\n```md\n[c](c.md)\n```\n\n[d]: Xd.md\n',
    );
  });

  it('summarises a paragraph as plain text of at most 160 characters', () => {
    expect(plainSummary('Read [the guide](x.md) and run `pnpm verify`.')).toBe(
      'Read the guide and run pnpm verify.',
    );
    const long = `${'A sentence that goes on. '.repeat(10)}`;
    expect(plainSummary(long).length).toBeLessThanOrEqual(160);
    expect(plainSummary(long).endsWith('.')).toBe(true);
  });

  it('turns the first heading into the title and keeps the body', () => {
    const page = toPage('# Settings\n\n<!-- generated -->\n\nKept in a file.\n\n## Editor\n', {
      from: 'docs/reference/settings.md',
      order: 2,
      repositoryUrl: REPO,
    });
    expect(page).toContain('title: "Settings"\ndescription: "Kept in a file."');
    expect(page).toContain('  order: 2\n---\n\nKept in a file.\n\n## Editor\n');
    expect(page).not.toContain('generated -->');
    expect(page).toContain(`(${REPO}/blob/main/docs/reference/settings.md)`);
  });

  it('refuses a file without a first heading', () => {
    expect(() => toPage('No heading', { from: 'x.md', order: 0, repositoryUrl: REPO })).toThrow(
      'must start with a "# " heading',
    );
  });
});
