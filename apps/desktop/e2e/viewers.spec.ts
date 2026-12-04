// viewers.spec.ts: the table, JSON and response viewers and the console's tables and groups.
//
// Why it exists: BUILD_BRIEF section 3.3 and ADR 0024, on the recorded
// `viewers` snippet, with an axe scan of each viewer in both colour schemes.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

const inspect = async (page: Page, line: number) => {
  await page
    .getByRole('region', { name: 'Results' })
    .getByRole('button', { name: new RegExp(`^Line ${line}:`) })
    .click();
  await expect(page.getByRole('tab', { name: 'Inspector' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
};

for (const colorScheme of ['dark', 'light'] as const) {
  test(`the inspector's viewers pass axe (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'viewers');
    for (const [line, viewer] of [
      [7, 'Table'],
      [10, 'JSON'],
      [18, 'Response'],
    ] as const) {
      await inspect(page, line);
      await expect(page.getByRole('tab', { name: viewer, exact: true })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expectAccessible(page);
    }
    await page.getByRole('tab', { name: 'Console' }).click();
    await expectAccessible(page);
  });
}

test('line 7 opens as a table', async ({ page }) => {
  await open(page, 'viewers');
  await inspect(page, 7);
  const panel = page.getByRole('tabpanel', { name: 'Inspector' });
  // The viewer's own panel is named by its tab.
  await expect(panel.getByRole('tabpanel', { name: 'Table' })).toBeVisible();
  await expect(panel.getByRole('columnheader')).toHaveText(['(index)', 'name', 'born', 'field']);
  await expect(panel.getByRole('cell', { name: '"Grace"' })).toBeVisible();
  await panel.getByRole('tab', { name: 'Tree' }).click();
  await expect(panel.getByRole('tree')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(panel.getByRole('tab', { name: 'Table' })).toHaveAttribute('aria-selected', 'true');
});

test('line 10 opens as a JSON tree', async ({ page }) => {
  await open(page, 'viewers');
  await inspect(page, 10);
  const tree = page.getByRole('tabpanel', { name: 'JSON' }).getByRole('tree');
  await expect(tree).toContainText('id');
  await expect(tree).toContainText('owner');
});

test('line 18 opens as a response', async ({ page }) => {
  await open(page, 'viewers');
  await inspect(page, 18);
  const panel = page.getByRole('tabpanel', { name: 'Response' });
  await expect(panel).toContainText('200 OK');
  await expect(panel).toContainText('content-type');
  await expect(panel).toContainText('application/json');
  await expect(panel.getByRole('tree')).toContainText('Write the docs');
});

test('the console prints console.table and groups', async ({ page }) => {
  await open(page, 'viewers');
  await page.getByRole('tab', { name: 'Console' }).click();
  const panel = page.getByRole('tabpanel', { name: /^Console/ });
  await expect(panel.getByRole('columnheader')).toHaveText(['(index)', 'name', 'born']);
  const totals = panel.getByRole('button', { name: /^Totals, group/ });
  await expect(totals).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toContainText('people 3');
  const details = panel.getByRole('button', { name: /^Details, group/ });
  await expect(details).toHaveAccessibleName('Details, group, closed');
  await expect(panel).not.toContainText('hidden until opened');
  await details.click();
  await expect(details).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toContainText('hidden until opened');
  await totals.click();
  await expect(panel).not.toContainText('people 3');
});

test('the inspected line stays in view when the inspector opens over it', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await open(page, 'viewers');
  await inspect(page, 18);
  const scroller = await page.locator('.cm-scroller').boundingBox();
  const number = page.locator('.cm-lineNumbers .cm-gutterElement').getByText('18', { exact: true });
  await expect(async () => {
    const box = await number.boundingBox();
    expect(box && scroller && box.y + box.height <= scroller.y + scroller.height).toBe(true);
  }).toPass({ timeout: 2_000 });
});
