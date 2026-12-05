// Tests for scripts/check-links.mjs (offline Markdown link checker).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorsOf, checkFile, linksOf, slugify, websitePage } from '../check-links.mjs';

test('slugify follows GitHub rules for punctuation and spaces', () => {
  assert.equal(slugify('3.1 Core experience — MUST'), '31-core-experience--must');
  assert.equal(slugify('Appendix A — `/goal` commands'), 'appendix-a--goal-commands');
});

test('anchorsOf numbers repeated headings and ignores fenced code', () => {
  const md = '# Intro\n## Setup\n## Setup\n```\n# not a heading\n```\n';
  assert.deepEqual([...anchorsOf(md)], ['intro', 'setup', 'setup-1']);
});

test('linksOf finds inline links but not ones inside code', () => {
  const md =
    'See [a](docs/a.md#x) and `[b](nope.md)`.\n```\n[c](also-nope.md)\n```\n[d](<with space.md> "title")';
  assert.deepEqual(linksOf(md), ['docs/a.md#x', 'with space.md']);
});

test('linksOf also finds reference-style link definitions', () => {
  assert.deepEqual(linksOf('See [the guide][g].\n\n[g]: docs/guide.md\n  [h]: <other file.md>\n'), [
    'docs/guide.md',
    'other file.md',
  ]);
});

test('website links resolve to the page that serves them', () => {
  assert.match(websitePage('/docs/install/') ?? '', /content\/docs\/docs\/install\.md$/);
  assert.match(websitePage('/docs/settings/') ?? '', /docs\/reference\/settings\.md$/);
  assert.match(websitePage('/download/') ?? '', /pages\/download\.astro$/);
  assert.match(websitePage('/') ?? '', /pages\/index\.astro$/);
  assert.equal(websitePage('/no/such/page/'), null);
});

test('website content is checked against website pages and their headings', () => {
  assert.deepEqual(checkFile('apps/website/src/content/docs/compare.md'), []);
});
