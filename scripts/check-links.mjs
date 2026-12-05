#!/usr/bin/env node
// scripts/check-links.mjs — finds broken relative links and anchors in Markdown.
//
// Why it exists: docs must not point at files or headings that do not exist
// (BUILD_BRIEF section 10, docs checks). It works offline: external http(s)
// links are not fetched, so `pnpm verify` never depends on the network.
// Links in website content (`/docs/install/`) are checked against the website's pages.
// Talks to: git (to list files that are not ignored) and the file system.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pageUrl, SYNCED } from '../apps/website/scripts/sync-docs.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Markdown here is website content, whose `/…/` links are website addresses. */
const WEBSITE_CONTENT = 'apps/website/src/content/docs/';

/** Folders whose Markdown we do not own (vendored tools). */
const IGNORED_PREFIXES = ['.claude/'];

/**
 * GitHub-style heading slug: lowercase, drop punctuation, spaces become dashes.
 * @param {string} heading
 */
export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/**
 * Anchors a Markdown document defines, with GitHub's -1, -2 suffixes for repeats.
 * @param {string} markdown
 */
export function anchorsOf(markdown) {
  const seen = new Map();
  const anchors = new Set();
  let inFence = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const m = !inFence && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const base = slugify(m[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchors.add(n === 0 ? base : `${base}-${n}`);
  }
  return anchors;
}

/**
 * Link targets in a Markdown document, skipping fenced and inline code.
 * @param {string} markdown
 */
export function linksOf(markdown) {
  const withoutCode = markdown
    .replace(/^\s*(```|~~~)[\s\S]*?^\s*\1/gm, '')
    .replace(/`[^`\n]*`/g, '');
  const link = /\]\(\s*(?:<([^>\n]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g;
  const definition = /^\s{0,3}\[[^\]]+\]:\s*(?:<([^>\n]+)>|(\S+))/gm; // [label]: target
  return [
    ...[...withoutCode.matchAll(link)].map((m) => m[1] ?? m[2]),
    ...[...withoutCode.matchAll(definition)].map((m) => m[1] ?? m[2]),
  ];
}

/**
 * The source file of a website page, such as `/docs/install/`, or null when there is none.
 * A page is a Markdown file in the content folder, a file copied there from the
 * repository by `sync-docs.mjs`, or an Astro page or endpoint.
 * @param {string} urlPath  The link's path, without its anchor.
 */
export function websitePage(urlPath) {
  const path = urlPath.replace(/^\/+|\/+$/g, '');
  const synced = SYNCED.find((file) => pageUrl(file.to) === (path ? `/${path}/` : '/'));
  if (synced) return join(root, synced.from);
  const pages = 'apps/website/src/pages/';
  const candidates = [
    ...['.md', '.mdx', '/index.md', '/index.mdx'].map((end) => `${WEBSITE_CONTENT}${path}${end}`),
    `${pages}${path || 'index'}.astro`,
    `${pages}${path}/index.astro`,
    `${pages}${path}.ts`,
  ];
  return candidates.map((file) => join(root, file)).find((file) => existsSync(file)) ?? null;
}

/**
 * Problems with the relative links in one file.
 * @param {string} file  Path relative to the repository root.
 * @returns {string[]}
 */
export function checkFile(file) {
  const abs = join(root, file);
  const text = readFileSync(abs, 'utf8');
  const problems = [];
  for (const link of linksOf(text)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue; // http:, https:, mailto: and similar
    const [pathPart, anchor] = link.split('#');
    const onWebsite = file.startsWith(WEBSITE_CONTENT) && pathPart.startsWith('/');
    const target = onWebsite
      ? websitePage(decodeURIComponent(pathPart))
      : pathPart
        ? resolve(dirname(abs), decodeURIComponent(pathPart))
        : abs;
    if (target === null) {
      problems.push(`${file}: link to missing website page "${link}"`);
      continue;
    }
    if (!existsSync(target)) {
      problems.push(`${file}: link to missing file "${link}"`);
      continue;
    }
    if (anchor && target.endsWith('.md') && statSync(target).isFile()) {
      if (!anchorsOf(readFileSync(target, 'utf8')).has(anchor.toLowerCase())) {
        problems.push(`${file}: link to missing heading "${link}"`);
      }
    }
  }
  return problems;
}

function main() {
  const files = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'],
    {
      cwd: root,
      encoding: 'utf8',
    },
  )
    .split('\n')
    .filter(
      (f) => f && existsSync(join(root, f)) && !IGNORED_PREFIXES.some((p) => f.startsWith(p)),
    );
  const problems = files.flatMap(checkFile);
  for (const p of problems) console.error(p);
  if (problems.length > 0) process.exit(1);
  console.log(`links: ${files.length} Markdown files, no broken relative links`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
