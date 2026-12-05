// screenshots.mjs: captures the app's screenshots into docs/screenshots/.
//
// Why it exists: BUILD_BRIEF section 8 asks for final screenshots of the real
// app, in both themes and three window sizes, for the README and the website.
// Browser-preview mode replays recorded runs, so every capture shows real
// output and the same code gives the same picture.
// Talks to: Vite (starts its own server on a free port), Playwright's
// Chromium, and the recorded snippets in `fixtures/snippets/`.
// Run: `pnpm screenshots` in apps/desktop.

import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const app = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('../../../docs/screenshots/', import.meta.url));
const SIZES = {
  small: { width: 800, height: 560 },
  medium: { width: 1280, height: 800 },
  large: { width: 1680, height: 1050 },
};
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

/** Opens a recorded snippet and waits for its run to end. */
async function open(page, query) {
  await page.goto(`/?${query}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => {
    const status = document.querySelector('footer [role="status"]');
    return status ? !/Ready|Starting|Running/.test(status.textContent ?? '') : true;
  });
}

async function palette(page, command) {
  await page.keyboard.press(`${mod}+Shift+P`);
  await page.getByRole('combobox', { name: 'Command palette' }).fill(command);
  await page.keyboard.press('Enter');
}

/** Each surface: how to get there from a fresh window. */
const SURFACES = {
  workspace: (page) => open(page, 'snippet=welcome'),
  inspector: async (page) => {
    await open(page, 'snippet=inspect');
    await page
      .getByRole('region', { name: 'Results' })
      .getByRole('button', { name: /^Line 9:/ })
      .click();
    await page.getByRole('tree').waitFor();
  },
  console: async (page) => {
    await open(page, 'snippet=console');
    await page.keyboard.press(`${mod}+J`);
    await page.getByRole('tabpanel').waitFor();
  },
  errors: (page) => open(page, 'snippet=errors'),
  compare: async (page) => {
    await open(page, 'snippet=compare');
    await palette(page, 'compare runtimes');
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('checkbox', { name: /^Bun/ }).check();
    await sheet.getByRole('checkbox', { name: /^Deno/ }).check();
    await sheet.getByRole('button', { name: 'Compare', exact: true }).click();
    await page.getByText('2 lines differ').waitFor();
  },
  benchmark: async (page) => {
    await open(page, 'snippet=bench');
    await page.locator('.cm-content').focus();
    await page.keyboard.press(`${mod}+Home`);
    for (let line = 1; line < 5; line++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+End');
    await page.keyboard.press(`${mod}+Shift+B`);
    for (const key of ['ArrowDown', 'ArrowDown', 'Home', 'Shift+ArrowDown', 'Shift+End']) {
      await page.keyboard.press(key);
    }
    await palette(page, 'benchmark selections');
    await page.getByRole('cell', { name: 'Fastest' }).waitFor();
  },
  palette: async (page) => {
    await open(page, 'snippet=welcome');
    await page.keyboard.press(`${mod}+Shift+P`);
    await page.getByRole('listbox').waitFor();
  },
  settings: async (page) => {
    await open(page, 'snippet=welcome');
    await page.keyboard.press(`${mod}+,`);
    await page.getByRole('heading', { name: 'Settings', level: 2 }).waitFor();
  },
  packages: async (page) => {
    await open(page, 'snippet=welcome');
    await palette(page, 'show packages');
    const add = page.getByRole('textbox', { name: 'Packages to install' });
    await add.fill('zod lodash@4');
    await add.press('Enter');
    await page.getByRole('rowheader', { name: 'zod' }).waitFor();
    await page.locator('.cm-content').focus();
  },
  onboarding: async (page) => {
    await open(page, 'runtimes=none');
    await page.getByRole('heading', { name: 'No JavaScript runtime found' }).waitFor();
  },
};

const server = await createServer({ root: app, server: { port: 1430, strictPort: false } });
await server.listen();
const baseURL = server.resolvedUrls.local[0];
const browser = await chromium.launch();
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
try {
  for (const colorScheme of ['dark', 'light']) {
    const shots = [
      ...Object.keys(SIZES).map((size) => ['workspace', size, 1]),
      ...Object.keys(SURFACES)
        .filter((surface) => surface !== 'workspace')
        .map((surface) => [surface, 'medium', 1]),
      // Sharp enough for the README and the website's first screen.
      ['workspace', 'medium', 2],
    ];
    for (const [surface, size, scale] of shots) {
      const name =
        scale === 2 ? `hero-${colorScheme}@2x.png` : `${surface}-${colorScheme}-${size}.png`;
      const context = await browser.newContext({
        baseURL,
        colorScheme,
        viewport: SIZES[size],
        deviceScaleFactor: scale,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await SURFACES[surface](page);
      // The editor draws its own caret, which `caret: 'hide'` does not reach.
      await page.screenshot({
        path: `${out}${name}`,
        animations: 'disabled',
        caret: 'hide',
        style: '.cm-cursorLayer { visibility: hidden; }',
      });
      await context.close();
      console.log(`saved ${name}`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
