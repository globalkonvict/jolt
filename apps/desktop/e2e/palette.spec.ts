// palette.spec.ts: the command palette from the mouse, by shortcut, and its
// theme picker, with an axe scan of each.
//
// Why it exists: the palette was hard to find and searched titles only. These
// flows open it from the status-line button, find commands by typing their
// shortcuts, and check that the theme picker previews a theme on the real
// page, restores it on Escape and keeps it on Enter.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

/** The editor ground the theme sets on the root, as the page computes it. */
const ground = (page: Page) =>
  page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--color-ground').trim(),
  );

test('the status-line button opens the palette, which finds commands by their shortcuts', async ({
  page,
}) => {
  await open(page, 'welcome');
  const button = page.getByRole('button', { name: /^Commands/ });
  await expect(button).toHaveAttribute('title', /^Command palette \(.+\)$/);
  await button.click();
  const input = page.getByRole('combobox', { name: 'Command palette' });
  await expect(input).toBeFocused();
  const options = page.getByRole('listbox').getByRole('option');
  await input.fill('cmd s');
  await expect(options).toHaveText([/^Save/]);
  await input.fill('ctrl+shift+p');
  await expect(options).toHaveText([/^Command palette/]);
  await input.fill('f9');
  await expect(options).toHaveText([/^Add or remove a logpoint/]);
  await expectAccessible(page);
});

for (const colorScheme of ['dark', 'light'] as const) {
  test(`the theme picker previews, restores on Escape and keeps on Enter (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'welcome');
    const before = await ground(page);
    const openPicker = async () => {
      await page.getByRole('button', { name: /^Commands/ }).click();
      await page.getByRole('combobox', { name: 'Command palette' }).fill('change theme');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('combobox', { name: 'Theme' })).toBeFocused();
    };
    const current = page.getByRole('listbox').getByRole('option', { selected: true });

    await openPicker();
    await expect(current).toHaveText(/^Match the system\s*Current/);
    await expectAccessible(page);
    // The list runs system, Dark, Light: step to the one the system is not showing.
    await page.keyboard.press('ArrowDown');
    if (colorScheme === 'dark') await page.keyboard.press('ArrowDown');
    await expect(current).toHaveText(/^Light|^Dark/);
    await expect.poll(() => ground(page)).not.toBe(before);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect.poll(() => ground(page)).toBe(before);

    await openPicker();
    await page.keyboard.press('ArrowDown');
    if (colorScheme === 'dark') await page.keyboard.press('ArrowDown');
    const picked = await ground(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeHidden();
    expect(await ground(page)).toBe(picked);
    expect(picked).not.toBe(before);
    await openPicker();
    await expect(current).toHaveText(/Current/);
    await expect(current).not.toHaveText(/^Match the system/);
  });
}
