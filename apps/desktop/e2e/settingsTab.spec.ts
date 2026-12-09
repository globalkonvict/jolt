// settingsTab.spec.ts: Settings opens in one tab of its own, beside the code tabs.
//
// Why it exists: opening Settings again must show the tab already open and
// give it the keyboard, never add a second one, and Cmd/Ctrl+W on Settings
// must close only it, leaving the code tab under it. Checked with axe in both
// colour schemes, with Settings shown and with it open behind the code.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

const palette = async (page: Page, command: string) => {
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await page.getByRole('combobox', { name: 'Command palette' }).fill(command);
  await page.keyboard.press('Enter');
};

test('Settings opens in one tab, takes the keyboard when opened again, and Cmd/Ctrl+W closes only it', async ({
  page,
}) => {
  await open(page, 'welcome');
  const strip = page.getByRole('tablist', { name: 'Open tabs' });
  const settings = strip.getByRole('tab', { name: 'Settings' });
  const code = strip.getByRole('tab', { name: 'scratch.ts' });
  const search = page.getByRole('searchbox', { name: 'Search settings' });
  const editor = page.getByRole('textbox', { name: /Code editor/ });

  await page.keyboard.press('ControlOrMeta+,');
  await expect(settings).toHaveAttribute('aria-selected', 'true');
  await expect(code).toHaveAttribute('aria-selected', 'false');
  await expect(search).toBeFocused();

  // A click on the code tab goes back to the code; Settings stays open beside it.
  await code.click();
  await expect(editor).toBeVisible();
  await expect(settings).toHaveAttribute('aria-selected', 'false');

  // Opening it again shows the same tab and its search.
  await page.keyboard.press('ControlOrMeta+,');
  await expect(settings).toHaveCount(1);
  await expect(settings).toHaveAttribute('aria-selected', 'true');
  await expect(search).toBeFocused();
  // And again while it shows, from the palette: still one tab, and the keyboard goes back to its search.
  await settings.focus();
  await palette(page, 'settings');
  await expect(search).toBeFocused();
  await expect(settings).toHaveCount(1);

  // The arrow keys move through it with the code tabs, keeping the keyboard in the strip.
  await settings.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(code).toBeFocused();
  await expect(code).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(settings).toBeFocused();
  await expect(settings).toHaveAttribute('aria-selected', 'true');

  // Cmd/Ctrl+W closes the Settings tab, not the code tab under it.
  await page.keyboard.press('ControlOrMeta+W');
  await expect(settings).toHaveCount(0);
  await expect(strip.getByRole('tab')).toHaveText(['scratch.ts']);
  await expect(code).toHaveAttribute('aria-selected', 'true');
  await expect(editor).toBeVisible();
});

for (const colorScheme of ['dark', 'light'] as const) {
  test(`the strip with a Settings tab passes axe (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'welcome');
    await page.keyboard.press('ControlOrMeta+,');
    await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectAccessible(page);
    await page.getByRole('tab', { name: 'scratch.ts' }).click();
    await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    await expectAccessible(page);
  });
}
