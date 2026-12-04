// everyday.spec.ts: the M3 surfaces, driven by keyboard where people would,
// with an axe scan of each in both colour schemes.
//
// Why it exists: BUILD_BRIEF sections 3.1, 3.2, 5.2 and 10: tabs, the command
// palette and shortcuts, settings, packages, snippets, environment variables
// and onboarding, all in browser-preview mode (packages and the Node.js
// install are simulated there; see `src/ipc/previewTools.ts`).
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

const palette = async (page: Page, command: string) => {
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await page.getByRole('combobox', { name: 'Command palette' }).fill(command);
  await page.keyboard.press('Enter');
};

for (const colorScheme of ['dark', 'light'] as const) {
  test(`every M3 surface passes axe (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'welcome');
    for (const sheet of [
      'Command palette',
      'Keyboard shortcuts',
      'Snippets',
      'Save as snippet',
      'Environment variables for this tab',
    ]) {
      if (sheet === 'Command palette') await page.keyboard.press('ControlOrMeta+Shift+P');
      else await palette(page, sheet);
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    }
    await palette(page, 'show packages');
    await expect(page.getByRole('tab', { name: 'Packages' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectAccessible(page);
    await palette(page, 'settings');
    await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
    await expectAccessible(page);
    await page.goto('/?runtimes=none');
    await expect(page.getByRole('heading', { name: 'No JavaScript runtime found' })).toBeVisible();
    await expectAccessible(page);
  });
}

test('tabs open, rename in place and close from the keyboard', async ({ page }) => {
  await open(page, 'welcome');
  const tabs = page.getByRole('tab', { name: /\.ts$/ });
  await palette(page, 'new tab');
  await expect(tabs).toHaveText(['scratch.ts', 'scratch-2.ts']);
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('F2');
  const name = page.getByRole('textbox', { name: 'Tab name' });
  await name.fill('a/b.ts');
  await name.press('Enter');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await name.fill('notes.js');
  await name.press('Enter');
  await expect(page.getByRole('tab', { name: 'notes.js' })).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'scratch.ts' })).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('tab', { name: /\.(ts|js)$/ })).toHaveText(['notes.js']);
});

test('the palette narrows by words or initials, and the reference lists the shortcuts', async ({
  page,
}) => {
  await open(page, 'welcome');
  await page.keyboard.press('ControlOrMeta+K');
  const input = page.getByRole('combobox', { name: 'Command palette' });
  await input.fill('sti');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText([/^Show the inspector/]);
  await input.fill('nothing like this');
  await expect(page.getByText('No command matches')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('F1');
  await expect(page.getByRole('row', { name: /Command palette/ })).toBeVisible();
});

test('settings apply at once, narrow by search and close with Escape', async ({ page }) => {
  await open(page, 'welcome');
  await page.keyboard.press('ControlOrMeta+,');
  await page.getByRole('searchbox', { name: 'Search settings' }).fill('font size');
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Editor']);
  const size = page.getByRole('spinbutton', { name: 'Code font size' });
  await size.fill('18');
  await size.press('Enter');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--code-size')))
    .toBe('18px');
  await size.fill('99');
  await expect(page.getByRole('alert')).toHaveText('From 10 to 28.');
  await page.getByRole('searchbox', { name: 'Search settings' }).focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeVisible();
});

test('packages install, list and remove, and the panel says where they go', async ({ page }) => {
  await open(page, 'welcome');
  await palette(page, 'show packages');
  const add = page.getByRole('textbox', { name: 'Packages to install' });
  await add.fill('zod lodash@4');
  await add.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Installing zod, lodash@4…' }),
  ).toBeVisible();
  await expect(page.getByRole('rowheader')).toHaveText(['lodash', 'zod']);
  await page.getByRole('button', { name: 'Remove zod' }).click();
  await expect(page.getByRole('rowheader')).toHaveText(['lodash']);
  await expect(page.getByText('never globally. Install scripts are off.')).toBeVisible();
});

test('snippets save, show and open in a new tab', async ({ page }) => {
  await open(page, 'welcome');
  await page.keyboard.press('ControlOrMeta+Shift+S');
  const name = page.getByRole('textbox', { name: 'Snippet name' });
  await name.fill('greeting.ts');
  await name.press('Enter');
  await expect(page.getByRole('status').first()).toHaveText('Saved snippet greeting.ts.');
  await page.keyboard.press('ControlOrMeta+Shift+O');
  await expect(page.getByRole('option', { name: 'greeting.ts' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('region', { name: 'Preview' })).toContainText('hello, world');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'greeting.ts' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('environment variables name the lines that are not NAME=value', async ({ page }) => {
  await open(page, 'welcome');
  await page.keyboard.press('ControlOrMeta+Shift+E');
  const text = page.getByRole('textbox', { name: /Variables/ });
  await text.fill('API_URL=http://localhost\nnot a variable');
  await expect(page.getByText('Line 2 is not NAME=value.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await text.fill('API_URL=http://localhost');
  await text.press('ControlOrMeta+Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('onboarding installs Node.js for the app only, can be cancelled, then shows the code', async ({
  page,
}) => {
  await page.goto('/?runtimes=none');
  await page.getByRole('button', { name: 'Install Node.js LTS' }).click();
  await expect(page.getByText(/MB/)).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('status')).toHaveText(/Cancelled/);
  await page.getByRole('button', { name: 'Install Node.js LTS' }).click();
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeVisible({ timeout: 10_000 });
});
