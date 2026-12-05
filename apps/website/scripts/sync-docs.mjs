#!/usr/bin/env node
// sync-docs.mjs: copies Markdown from the repository into the website's content folder.
//
// Why it exists: the changelog, the roadmap, the settings and shortcuts
// references and the contributor guides each have one copy, in the repository
// (BUILD_BRIEF section 12; ADR 0027). Before each build this script copies them
// into `src/content/docs` (ignored by git) as Starlight pages. Each file's first
// heading becomes the page title, its first paragraph the page description,
// and relative links point at the matching website page or at the repository.
// Talks to: the repository's Markdown files and `product.json`.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const content = fileURLToPath(new URL('../src/content/docs/', import.meta.url));

const HOW_TO = [
  'add-a-runtime-adapter',
  'add-an-output-viewer',
  'add-a-theme',
  'add-a-setting',
  'add-a-setting-end-to-end',
  'add-a-command',
  'debug',
  'update-dependencies',
  'cut-a-release',
  'deploy-website',
];

/**
 * Every synced file: where it lives in the repository and where it goes in the
 * content folder. Pages under one folder keep this order in the sidebar.
 */
export const SYNCED = [
  { from: 'CHANGELOG.md', to: 'changelog.md' },
  { from: 'docs/ROADMAP.md', to: 'roadmap.md' },
  { from: 'docs/reference/settings.md', to: 'docs/settings.md' },
  { from: 'docs/reference/shortcuts.md', to: 'docs/shortcuts.md' },
  { from: 'CONTRIBUTING.md', to: 'contribute/index.md' },
  { from: 'docs/tutorials/first-change.md', to: 'contribute/first-change.md' },
  ...HOW_TO.map((name) => ({ from: `docs/how-to/${name}.md`, to: `contribute/${name}.md` })),
];

/**
 * The website address of a content file, such as `/docs/settings/`.
 * @param {string} to a path in the content folder
 */
export function pageUrl(to) {
  return `/${to.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '/')}`;
}

/**
 * Where a relative link in a synced file should point on the website.
 * @param {string} link the link as written
 * @param {string} from the repository path of the file that holds it
 * @param {string} repositoryUrl the repository's web address
 * @returns {string}
 */
export function rewriteLink(link, from, repositoryUrl) {
  if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(link)) return link;
  const [pathPart, anchor] = link.split('#');
  const target = posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(pathPart)));
  const hash = anchor === undefined ? '' : `#${anchor}`;
  const synced = SYNCED.find((file) => file.from === target);
  if (synced) return `${pageUrl(synced.to)}${hash}`;
  // shortcut: assumes a GitHub-style address; other hosts need another path (docs/how-to/deploy-website.md).
  return `${repositoryUrl}/blob/main/${target}${hash}`;
}

/**
 * Rewrites the relative link targets in Markdown, leaving code untouched.
 * @param {string} markdown
 * @param {(link: string) => string} rewrite
 */
export function rewriteLinks(markdown, rewrite) {
  // Odd parts are fenced blocks or inline code.
  const parts = markdown.split(/(^\s*(?:```|~~~)[\s\S]*?^\s*(?:```|~~~)\s*$|`[^`\n]*`)/m);
  return parts
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(/(\]\(\s*)([^)\s]+)/g, (_, open, link) => open + rewrite(link))
            .replace(/^(\s{0,3}\[[^\]]+\]:\s*)(\S+)/gm, (_, open, link) => open + rewrite(link)),
    )
    .join('');
}

/**
 * A short plain-text summary of a paragraph of Markdown, for the page description.
 * @param {string} paragraph
 */
export function plainSummary(paragraph) {
  const text = paragraph
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= 160) return text;
  const sentenceEnd = text.lastIndexOf('. ', 160);
  return sentenceEnd > 40 ? text.slice(0, sentenceEnd + 1) : `${text.slice(0, 157)}…`;
}

/**
 * Turns one repository Markdown file into a Starlight page.
 * @param {string} markdown the file's text
 * @param {{ from: string, order: number, repositoryUrl: string }} options
 */
export function toPage(markdown, { from, order, repositoryUrl }) {
  const withoutComments = markdown.replace(/^<!--[\s\S]*?-->\s*\n/gm, '');
  const heading = /^# (.+)\n+/.exec(withoutComments);
  if (!heading) throw new Error(`${from} must start with a "# " heading; it becomes the title.`);
  const body = withoutComments.slice(heading[0].length);
  const firstParagraph = body.split(/\n\s*\n/).find((p) => !/^\s*[#|>`*-]/.test(p)) ?? '';
  const source = `${repositoryUrl}/blob/main/${from}`;
  return [
    '---',
    `title: ${JSON.stringify(heading[1].trim())}`,
    `description: ${JSON.stringify(plainSummary(firstParagraph))}`,
    'sidebar:',
    `  order: ${order}`,
    '---',
    '',
    rewriteLinks(body, (link) => rewriteLink(link, from, repositoryUrl)).trimEnd(),
    '',
    `This page is generated from [\`${from}\`](${source}) in the repository.`,
    '',
  ].join('\n');
}

function main() {
  const { repositoryUrl } = JSON.parse(readFileSync(join(repo, 'product.json'), 'utf8'));
  SYNCED.forEach(({ from, to }, order) => {
    const page = toPage(readFileSync(join(repo, from), 'utf8'), { from, order, repositoryUrl });
    const out = join(content, to);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, page);
  });
  console.log(`sync-docs: ${SYNCED.length} pages copied into src/content/docs`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
