// terminal.spec.ts: the terminal tab, typed into through the real xterm.js and the preview's stand-in.
//
// Why it exists: Ctrl+` must open the terminal with the keyboard in it and
// bring the keyboard back to the code; the shell must keep its own keys
// (Ctrl+K here, on Windows and Linux rules); and the terminal must keep its
// text while another panel tab shows. The stand-in echoes and says what the
// desktop app would run, so what is typed can be checked. Checked with axe in
// both colour schemes.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

const host = (page: Page) => page.locator('#terminal-host');
const input = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const editor = (page: Page) => page.getByRole('textbox', { name: /Code editor/ });
const toggle = (page: Page) => page.keyboard.press('Control+Backquote');

// Windows and Linux rules on every host: there Mod is Ctrl, so Ctrl+K is both the palette's
// shortcut and the shell's kill-line, and the shell must win.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Linux x86_64' }),
  );
});

/** Opens the terminal with Ctrl+` and waits for the stand-in's banner. */
async function openTerminal(page: Page) {
  await open(page, 'welcome');
  await editor(page).click();
  await toggle(page);
  await expect(page.getByRole('tab', { name: 'Terminal' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(input(page)).toBeFocused();
  await expect(host(page)).toContainText('This is the browser preview of the terminal.');
}

test('Ctrl+` opens the terminal, the shell keeps Ctrl+K, the text stays, and Ctrl+` goes back', async ({
  page,
}) => {
  await openTerminal(page);

  await page.keyboard.type('echo hi');
  await page.keyboard.press('Enter');
  await expect(host(page)).toContainText('The desktop app would run: echo hi');

  // Ctrl+K opens the palette elsewhere; in the terminal it is the shell's.
  await page.keyboard.press('Control+K');
  await expect(page.getByRole('combobox', { name: 'Command palette' })).toHaveCount(0);
  // Escape is the shell's too (vim needs it): the keyboard stays in the terminal.
  await page.keyboard.press('Escape');
  await expect(input(page)).toBeFocused();

  // Another panel tab only hides the terminal: its text is there when it comes back.
  await page.getByRole('tab', { name: /Console/ }).click();
  await expect(host(page)).toBeHidden();
  await page.getByRole('tab', { name: 'Terminal' }).click();
  await expect(host(page)).toContainText('The desktop app would run: echo hi');

  await input(page).focus();
  await toggle(page);
  await expect(page.getByRole('button', { name: 'Show panel' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(editor(page)).toBeFocused();

  // And again: the same terminal, its text kept, takes the keyboard.
  await toggle(page);
  await expect(input(page)).toBeFocused();
  await expect(host(page)).toContainText('The desktop app would run: echo hi');
});

test('the terminal follows the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openTerminal(page);
  const ground = () =>
    page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.background = 'var(--color-ground)';
      document.body.append(probe);
      const colour = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return colour;
    });
  // xterm.js paints its ground on the scrolling element that covers the terminal.
  const drawn = () =>
    host(page)
      .locator('.xterm-scrollable-element')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const dark = await ground();
  await expect.poll(drawn).toBe(dark);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(ground).not.toBe(dark);
  await expect.poll(drawn).toBe(await ground());
});

test('Settings has a Terminal section', async ({ page }) => {
  await open(page, 'welcome');
  await page.keyboard.press('Control+,');
  const section = page.getByRole('region', { name: 'Terminal' });
  await expect(section).toBeVisible();
  await expect(section.getByRole('combobox', { name: 'Shell' })).toBeVisible();
  await expect(section.getByRole('spinbutton', { name: 'Terminal font size' })).toHaveValue('13');
});

for (const colorScheme of ['dark', 'light'] as const) {
  test(`the terminal panel passes axe (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openTerminal(page);
    await page.keyboard.type('echo hi');
    await page.keyboard.press('Enter');
    await expect(host(page)).toContainText('The desktop app would run: echo hi');
    await expectAccessible(page);
  });
}
