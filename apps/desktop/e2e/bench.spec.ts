// bench.spec.ts: benchmark mode in the browser preview, on the `bench` snippet,
// whose benchmark of lines 5 and 7-8 is recorded on each runtime.
//
// Why it exists: BUILD_BRIEF section 3.3 (benchmark mode, SHOULD) and ADR 0025:
// several selections are made with the mouse, or kept one by one from the
// keyboard, timed, and compared in a table that passes axe in both colour schemes.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

/**
 * The middle of the start or end of a code line's text, for the mouse. Not
 * `locator.click()`: it scrolls the whole line box, wider than the editor, into view.
 */
async function edge(page: Page, line: number, end: boolean) {
  return page
    .locator('.cm-line')
    .nth(line - 1)
    .evaluate((el, atEnd) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      return { x: atEnd ? text.right + 2 : text.left + 1, y: text.top + text.height / 2 };
    }, end);
}

for (const colorScheme of ['dark', 'light'] as const) {
  test(`selections are timed against each other and compared (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'bench');
    // Line 5 with the keyboard, then lines 7-8 added with a modifier and the mouse.
    const five = await edge(page, 5, false);
    await page.mouse.click(five.x, five.y);
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+End');
    const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
    const from = await edge(page, 7, false);
    const to = await edge(page, 8, true);
    await page.keyboard.down(modifier);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up(modifier);

    await page.keyboard.press('ControlOrMeta+Shift+P');
    await page.getByRole('combobox', { name: 'Command palette' }).fill('benchmark');
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Benchmark selections' });
    await expect(sheet.getByRole('rowheader', { name: /Selection 2, lines 7–8/ })).toBeVisible();
    await expect(sheet.getByRole('cell', { name: 'Fastest' })).toBeVisible();
    await expect(sheet.getByRole('cell', { name: /× slower$/ })).toBeVisible();
    await expect(sheet.getByText(/A micro-benchmark/)).toBeVisible();
    await expectAccessible(page);
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toBeHidden();
  });
}

test('selections are kept for a benchmark with the keyboard alone', async ({ page }) => {
  await open(page, 'bench');
  await page.locator('.cm-content').focus();
  // Line 5, kept with the shortcut; then lines 7-8 as the live selection.
  await page.keyboard.press('ControlOrMeta+Home');
  for (let line = 1; line < 5; line++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+End');
  await page.keyboard.press('ControlOrMeta+Shift+B');
  await expect(page.locator('.cm-benchKept')).toHaveText('numbers.map((n) => n * 2);');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+End');

  await page.keyboard.press('ControlOrMeta+Shift+P');
  await page.getByRole('combobox', { name: 'Command palette' }).fill('benchmark selections');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Benchmark selections' });
  await expect(sheet.getByRole('rowheader', { name: /Selection 1, line 5/ })).toBeVisible();
  await expect(sheet.getByRole('rowheader', { name: /Selection 2, lines 7–8/ })).toBeVisible();
  await expect(sheet.getByRole('cell', { name: 'Fastest' })).toBeVisible();
  // Still marked while the table shows which selection is which.
  await expect(page.locator('.cm-benchKept')).toHaveCount(1);
  await page.keyboard.press('Escape');
  // Used once, the kept selection is gone.
  await expect(page.locator('.cm-benchKept')).toHaveCount(0);
});
