#!/usr/bin/env node
// serve-dist.mjs: serves the built site the way Cloudflare Pages would.
//
// Why it exists: the Lighthouse gate and the end-to-end tests must see the
// site with its real headers (`public/_headers`, copied into `dist`), so a
// Content Security Policy that breaks a page or the demo fails a check here
// rather than after a deploy. `node scripts/serve-dist.mjs <port>` keeps it running.
// Talks to: `dist/`; used by `lighthouse.mjs` and `playwright.config.ts`.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The build output folder. */
export const dist = fileURLToPath(new URL('../dist/', import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.wasm': 'application/wasm',
};

/**
 * The rules of a Cloudflare `_headers` file: a path pattern, then indented headers.
 * Only `*` wildcards are supported, which is all this site uses.
 * @param {string} text
 * @returns {{ pattern: RegExp, headers: [string, string][] }[]}
 */
export function parseHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const source = line
        .trim()
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');
      rules.push({ pattern: new RegExp(`^${source}$`), headers: [] });
    } else if (rules.length > 0) {
      const at = line.indexOf(':');
      rules.at(-1).headers.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
    }
  }
  return rules;
}

/**
 * The file in `root` for a URL path, as a static host resolves it, or null.
 * @param {string} urlPath
 * @param {string} [root] the folder served, `dist` unless a test gives another
 */
export function fileFor(urlPath, root = dist) {
  const path = normalize(join(root, decodeURIComponent(urlPath)));
  if (!path.startsWith(root)) return null;
  for (const candidate of [path, join(path, 'index.html'), `${path}.html`]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/**
 * Starts a server for `dist` on 127.0.0.1. Unknown paths get `404.html` with status 404.
 * @param {number} [port] 0 picks a free port
 * @returns {Promise<import('node:http').Server>}
 */
export function serve(port = 0) {
  if (!existsSync(join(dist, 'index.html'))) {
    throw new Error('no build in apps/website/dist. Run `pnpm --filter website run build`.');
  }
  const rules = parseHeaders(readFileSync(join(dist, '_headers'), 'utf8'));
  const server = createServer((request, response) => {
    const urlPath = new URL(request.url ?? '/', 'http://localhost').pathname;
    const found = fileFor(urlPath);
    const file = found ?? join(dist, '404.html');
    for (const rule of rules.filter((r) => r.pattern.test(urlPath))) {
      for (const [name, value] of rule.headers) response.setHeader(name, value);
    }
    response.statusCode = found ? 200 : 404;
    response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
    response.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const server = await serve(Number(process.argv[2] ?? 0));
  console.log(`serving dist at http://127.0.0.1:${server.address().port}`);
}
