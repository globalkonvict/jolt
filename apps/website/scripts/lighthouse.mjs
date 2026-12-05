#!/usr/bin/env node
// lighthouse.mjs: fails unless the built site scores 95 or more in every Lighthouse category.
//
// Why it exists: BUILD_BRIEF section 12 requires Lighthouse 95+ in all four
// categories on the landing page and one docs page; `pnpm verify --full` runs
// this. It serves `dist` the way Cloudflare Pages would, with the headers from
// `public/_headers`, so a header that breaks a page also fails here. Lighthouse
// runs its default mobile test in the installed Chrome (or CHROME_PATH). It
// also fails on any layout shift at all, which the brief rules out.
// Talks to: `serve-dist.mjs`, the Lighthouse command line and Chrome.

import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { serve } from './serve-dist.mjs';

const PAGES = ['/', '/docs/using/'];
const MINIMUM = 95;

/**
 * Lighthouse's category scores for one page, from 0 to 100, and its layout shift.
 * @param {string} url
 */
async function scores(url) {
  const bin = fileURLToPath(new URL('../node_modules/.bin/lighthouse', import.meta.url));
  const { stdout } = await promisify(execFile)(
    bin,
    [url, '--output=json', '--quiet', '--chrome-flags=--headless=new'],
    { maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' },
  );
  const report = JSON.parse(stdout);
  const categories = Object.fromEntries(
    Object.values(report.categories).map((c) => [c.title, Math.round(c.score * 100)]),
  );
  return { categories, shift: report.audits['cumulative-layout-shift'].numericValue };
}

async function main() {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  let failed = false;
  try {
    for (const page of PAGES) {
      const { categories, shift } = await scores(base + page);
      const low = Object.entries(categories).filter(([, score]) => score < MINIMUM);
      const bad = low.length > 0 || shift > 0;
      failed ||= bad;
      const line = Object.entries(categories).map(([name, score]) => `${name} ${score}`);
      console.log(`${bad ? 'FAIL' : 'ok  '} ${page}: ${line.join(', ')}, layout shift ${shift}`);
    }
  } finally {
    server.close();
  }
  if (failed) {
    console.error(
      `lighthouse: a category scored below ${MINIMUM} or the layout shifted; open the report with \`npx lighthouse <url> --view\`.`,
    );
    process.exit(1);
  }
  console.log(
    `lighthouse: ${PAGES.length} pages, every category ${MINIMUM} or more, no layout shift`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
