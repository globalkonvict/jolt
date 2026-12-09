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

test('tabs open, rename in place, close and reopen from the keyboard', async ({ page }) => {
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
  await page.keyboard.press('ControlOrMeta+Shift+T');
  await expect(page.getByRole('tab', { name: /\.(ts|js)$/ })).toHaveText([
    'notes.js',
    'scratch.ts',
  ]);
  // A new tab from the + button is ready to type into.
  await page.getByRole('button', { name: 'New tab' }).click();
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeFocused();
});

test('a new tab with the console open keeps the window', async ({ page }) => {
  await open(page, 'welcome');
  await page.keyboard.press('ControlOrMeta+J');
  await palette(page, 'new tab');
  await expect(page.getByRole('tab', { name: /\.ts$/ })).toHaveText(['scratch.ts', 'scratch-2.ts']);
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeVisible();
});

test('tabs past the strip’s width are counted at its ends, and a click brings one in', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 600 });
  await open(page, 'welcome');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ControlOrMeta+T');
  // The new tab is the last and in view, so the hidden ones are on the left.
  const left = page.locator('[class*="more"]').first();
  await expect(left).toHaveText(/^\+\d+$/);
  await left.click();
  // In view within the strip, give or take a sub-pixel edge.
  const strip = page.getByRole('tablist', { name: 'Open tabs' });
  await expect(strip.getByRole('tab', { selected: true })).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator('[class*="more"]').last()).toHaveText(/^\+\d+$/);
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
  const search = page.getByRole('searchbox', { name: 'Search settings' });
  await expect(search).toBeFocused();
  await search.fill('font size');
  // The code's font size, and the terminal's.
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Editor', 'Terminal']);
  // The index marks the section in view.
  await expect(page.getByRole('link', { name: 'Editor' })).toHaveAttribute('aria-current', 'true');
  const size = page.getByRole('spinbutton', { name: 'Code font size' });
  await size.fill('18');
  await size.press('Enter');
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--code-size')))
    .toBe('18px');
  await size.fill('99');
  await size.press('Enter');
  // An invalid value stays, with its range, so it can be fixed.
  await expect(page.getByRole('alert')).toHaveText('Use a number from 10 to 28.');
  await expect(size).toHaveValue('99');
  // Rows that act, and other words for a setting, are found too.
  await search.fill('dark');
  await expect(page.getByRole('combobox', { name: 'Theme' })).toBeVisible();
  await search.fill('environment');
  await expect(page.getByRole('button', { name: 'Edit…' })).toBeVisible();
  await search.fill('wrap');
  await page.getByText('Wrap long lines', { exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Wrap long lines' })).toBeChecked();
  // The first Escape clears the search; the next goes back to the code, ready to type.
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await search.press('Escape');
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeFocused();
  // Run from Settings goes back to the code, where its results show.
  await page.keyboard.press('ControlOrMeta+,');
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Results' })).toBeVisible();
});

test('packages install, list and remove, and the panel says where they go', async ({ page }) => {
  await open(page, 'welcome');
  await palette(page, 'show packages');
  const add = page.getByRole('combobox', { name: 'Packages to install' });
  await add.fill('zod lodash@4');
  await add.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Installing zod, lodash@4…' }),
  ).toBeVisible();
  await expect(page.getByRole('rowheader')).toHaveText(['lodash', 'zod']);
  // From the keyboard (a click does not focus a button in WebKit, so focus stays where it was).
  await page.getByRole('button', { name: 'Remove zod' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('rowheader')).toHaveText(['lodash']);
  // Focus moves to the row that took its place, not to the top of the page.
  await expect(page.getByRole('button', { name: 'Remove lodash' })).toBeFocused();
  // Escape leaves the panel for the code.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeFocused();
  await expect(page.getByText('never globally. Install scripts are off.')).toBeVisible();
});

test('the add field suggests packages from npm, chosen by keyboard', async ({ page }) => {
  await open(page, 'welcome');
  await palette(page, 'show packages');
  const add = page.getByRole('combobox', { name: 'Packages to install' });
  const found = page.getByRole('listbox', { name: 'Packages found on npm' });
  await add.fill('zod loda');
  await expect(found.getByRole('option')).toHaveCount(2);
  await expectAccessible(page);
  await add.press('ArrowDown');
  await expect(found.getByRole('option', { name: /^lodash 4/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await add.press('Enter');
  await expect(add).toHaveValue('zod lodash');
  await expect(found).toBeHidden();
  await add.press('Enter');
  await expect(page.getByRole('rowheader')).toHaveText(['lodash', 'zod']);
});

test('a slow removal leaves focus where the person moved it', async ({ page }) => {
  await open(page, 'welcome');
  await palette(page, 'show packages');
  const add = page.getByRole('combobox', { name: 'Packages to install' });
  await add.fill('zod lodash');
  await add.press('Enter');
  await expect(page.getByRole('rowheader')).toHaveText(['lodash', 'zod']);
  // Each simulated step takes 120 ms, long enough to move on before the removal ends.
  await page.getByRole('button', { name: 'Remove zod' }).click();
  await add.focus();
  await expect(page.getByRole('rowheader')).toHaveText(['lodash']);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(add).toBeFocused();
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
  // Deleting takes a second, separate click: a double-click on Delete only asks and takes it back.
  await page.keyboard.press('ControlOrMeta+Shift+O');
  await page.getByRole('button', { name: 'Delete', exact: true }).dblclick();
  await expect(page.getByRole('option', { name: 'greeting.ts' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete greeting.ts for good' }).click();
  await expect(page.getByText('No snippets yet.', { exact: false })).toBeVisible();
});

test('environment variables name the lines that are not NAME=value', async ({ page }) => {
  await open(page, 'welcome');
  await page.keyboard.press('ControlOrMeta+Shift+E');
  const text = page.getByRole('textbox', { name: /Variables/ });
  await text.fill('API_URL=http://localhost\nnot a variable');
  await expect(page.getByText('Line 2 is not NAME=value: “not a variable”.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  // Unsaved text: a click outside the sheet does not throw it away.
  await page.mouse.click(8, 300);
  await expect(page.getByRole('dialog')).toBeVisible();
  await text.fill('API_URL=http://localhost');
  await text.press('ControlOrMeta+Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('onboarding installs Node.js for the app only, can be cancelled, then shows the code', async ({
  page,
}) => {
  await page.goto('/?runtimes=none');
  const install = page.getByRole('button', { name: 'Install Node.js LTS' });
  await install.click();
  await expect(page.getByText(/MB/)).toBeVisible();
  // Focus follows the control that replaces the one clicked.
  const cancel = page.getByRole('button', { name: 'Cancel' });
  await expect(cancel).toBeFocused();
  await cancel.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Cancelled' })).toBeVisible();
  await expect(install).toBeFocused();
  await install.press('Enter');
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Node.js installed for Jolt at /preview/')).toBeVisible();
});

test('onboarding leads to Settings and back to itself while no runtime is found', async ({
  page,
}) => {
  await page.goto('/?runtimes=none');
  await page.getByRole('button', { name: 'Scan again' }).click();
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible();
  await page.getByRole('button', { name: 'Back to code' }).click();
  await expect(page.getByRole('heading', { name: 'No JavaScript runtime found' })).toBeVisible();
});
