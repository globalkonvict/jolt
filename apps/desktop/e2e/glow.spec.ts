// glow.spec.ts: the neon glow behind code follows the "Glow brightness" setting,
// its palette commands and the system's "more contrast" preference.
//
// Why it exists: the glow is CSS (`--code-glow` in global.css), mixed from the
// theme's `glow` token and the setting, which jsdom cannot compute. This checks
// what Chromium and WebKit compute, with Retrowave, whose tokens each glow in
// their own colour.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Locator, type Page, test } from '@playwright/test';
import { open } from './app';

const palette = async (page: Page, command: string) => {
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await page.getByRole('combobox', { name: 'Command palette' }).fill(command);
  await page.keyboard.press('Enter');
};

const shadowOf = (element: Locator) => element.evaluate((e) => getComputedStyle(e).textShadow);

/**
 * Whether a computed `text-shadow` draws anything: some layer's colour is not fully transparent.
 * Both engines write a color-mix() result as `color(srgb r g b / alpha)`; `none` has no colour.
 */
const glows = (shadow: string) =>
  (shadow.match(/color\([^)]*\)/g) ?? []).some((colour) => !colour.endsWith('/ 0)'));

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'jolt-file:settings.json',
      JSON.stringify({ 'appearance.theme': 'retrowave' }),
    ),
  );
  await open(page, 'welcome');
});

test('Toggle glow takes Retrowave to the static look and back', async ({ page }) => {
  const content = page.locator('.cm-content');
  expect(glows(await shadowOf(content))).toBe(true);
  // Each token glows in its own colour: a keyword and a function name differ.
  const keyword = page.locator('.cm-line span', { hasText: /^const$/ }).first();
  const call = page.locator('.cm-line span', { hasText: /^toUpperCase$/ });
  expect(await shadowOf(keyword)).not.toBe(await shadowOf(call));

  await palette(page, 'toggle glow');
  await expect.poll(async () => glows(await shadowOf(content))).toBe(false);
  expect(glows(await shadowOf(keyword))).toBe(false);

  await palette(page, 'toggle glow');
  await expect.poll(async () => glows(await shadowOf(content))).toBe(true);
  await palette(page, 'dimmer glow');
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.style.getPropertyValue('--glow-amount')),
    )
    .toBe('90%');
});

test('asking the system for more contrast turns the glow off', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' });
  await expect.poll(() => shadowOf(page.locator('.cm-content'))).toBe('none');
});
