// serve-dist.test.mjs: the local server reads `_headers` and resolves paths as Cloudflare Pages does.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileFor, parseHeaders } from './serve-dist.mjs';

describe('serve-dist', () => {
  it('reads each path pattern and its indented headers', () => {
    const rules = parseHeaders(
      '# comment\n/*\n  X-Frame: SAMEORIGIN\n  A: b: c\n\n/_astro/*\n  Cache-Control: immutable\n',
    );
    expect(rules.map((r) => r.headers)).toEqual([
      [
        ['X-Frame', 'SAMEORIGIN'],
        ['A', 'b: c'],
      ],
      [['Cache-Control', 'immutable']],
    ]);
    expect(rules[0].pattern.test('/docs/using/')).toBe(true);
    expect(rules[1].pattern.test('/_astro/a.css')).toBe(true);
    expect(rules[1].pattern.test('/_astroX')).toBe(false);
  });

  it('finds files, folder indexes and .html pages, and nothing outside the folder', () => {
    const root = `${mkdtempSync(join(tmpdir(), 'dist-'))}${sep}`;
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'index.html'), '');
    writeFileSync(join(root, 'docs', 'index.html'), '');
    writeFileSync(join(root, '404.html'), '');
    expect(fileFor('/', root)).toBe(join(root, 'index.html'));
    expect(fileFor('/docs/', root)).toBe(join(root, 'docs', 'index.html'));
    expect(fileFor('/404', root)).toBe(join(root, '404.html'));
    expect(fileFor('/missing/', root)).toBeNull();
    expect(fileFor('/../../etc/passwd', root)).toBeNull();
  });
});
