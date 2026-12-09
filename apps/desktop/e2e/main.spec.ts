// main.spec.ts: the main window's flows, in browser-preview mode, with accessibility checks.
//
// Why it exists: BUILD_BRIEF sections 3.1 and 10. Each test replays a run the
// real engine recorded (fixtures/snippets) and checks what a person sees and
// can do with a keyboard, plus an axe scan in both colour schemes.
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, test } from '@playwright/test';
import { expectAccessible, open } from './app';

const results = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Results' });

for (const colorScheme of ['dark', 'light'] as const) {
  test(`passes axe with the console and inspector open (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'inspect');
    await expectAccessible(page);
    await results(page)
      .getByRole('button', { name: /^Line 9:/ })
      .click();
    await expect(page.getByRole('tree')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('tab', { name: /Console/ }).click();
    await open(page, 'console');
    await page.getByRole('tab', { name: /Console/ }).click();
    await expectAccessible(page);
  });
}

/** Fails unless every result in view sits on its code line's baseline. */
async function expectRowsOnTheirLines(page: import('@playwright/test').Page) {
  const rows = results(page).locator('button[data-line]');
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  let compared = 0;
  for (let i = 0; i < count; i += 1) {
    const row = rows.nth(i);
    const line = Number(await row.getAttribute('data-line'));
    const box = await row.boundingBox();
    // By its number in the gutter: the editor leaves lines far off screen out of the page.
    const number = page.locator('.cm-lineNumbers .cm-gutterElement').getByText(String(line), {
      exact: true,
    });
    const lineBox = (await number.count()) === 1 ? await number.boundingBox() : null;
    if (!box || !lineBox) continue; // Outside the visible area.
    expect(Math.abs(box.y - lineBox.y), `line ${line}`).toBeLessThan(1);
    compared += 1;
  }
  expect(compared, 'rows checked against their lines').toBeGreaterThan(0);
}

test('each result sits on its line, also after scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 320 });
  await open(page, 'welcome');
  const check = () => expectRowsOnTheirLines(page);
  await check();
  await page.locator('.cm-scroller').evaluate((el) => {
    el.scrollTop = 150;
  });
  await page.waitForTimeout(50);
  await check();
  // Scrolling over the results scrolls the editor too.
  await results(page).hover();
  await page.mouse.wheel(0, -150);
  await expect.poll(() => page.locator('.cm-scroller').evaluate((el) => el.scrollTop)).toBe(0);
  // A row the browser scrolls into view itself (Tab, a screen reader) takes the editor along.
  await results(page)
    .locator('button[data-line]')
    .last()
    .evaluate((el) => el.focus());
  await expect
    .poll(() => page.locator('.cm-scroller').evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  // The rows follow on the editor's scroll event, which lands a frame after scrollTop changes.
  await expect(check).toPass({ timeout: 2_000 });
});

test('a loop line lists every result under it, and the lines below make room', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await open(page, 'welcome');
  const toggle = results(page).getByRole('button', { name: 'Show every result of line 15' });
  await toggle.click();
  const list = results(page).getByRole('list', { name: 'Every result of line 15, oldest first' });
  // Each item is its pass number, then the value.
  await expect(list.locator('li > span:last-child')).toHaveText(['10', '20', '30']);
  // The editor grew under line 15, so line 18's result is still on line 18.
  await expectRowsOnTheirLines(page);
  const band = await page.locator('.cm-historyBand').boundingBox();
  const listBox = await list.boundingBox();
  expect(Math.abs((band?.y ?? 0) - (listBox?.y ?? 1))).toBeLessThan(1);
  expect(Math.abs((band?.height ?? 0) - (listBox?.height ?? 1))).toBeLessThan(1);
  await expectAccessible(page);
  // From the keyboard: Left closes the list on its row, Right opens it again.
  const row = results(page).locator('button[data-line="15"]');
  await row.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(list).toHaveCount(0);
  await expect(page.locator('.cm-historyBand')).toHaveCount(0);
  await expectRowsOnTheirLines(page);
  await page.keyboard.press('ArrowRight');
  await expect(list.getByRole('listitem')).toHaveCount(3);
  await expect(row).toBeFocused();
});

test('a keyboard user can reach a result and inspect it', async ({ page }) => {
  await open(page, 'inspect');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  const first = results(page).getByRole('button', { name: /^Line 9:/ });
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(results(page).getByRole('button', { name: /^Line 10: 120/ })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  const tree = page.getByRole('tree', { name: 'Value from line 9' });
  await expect(tree).toBeVisible();
  // customer > address > geo: geo was cut off at depth 3 and is fetched on open.
  const item = (name: string) =>
    tree
      .getByRole('treeitem')
      .filter({ hasText: new RegExp(`^${name}`) })
      .first();
  await tree.getByRole('treeitem').first().focus();
  await page.keyboard.press('ArrowDown'); // id
  await page.keyboard.press('ArrowDown'); // customer
  await page.keyboard.press('ArrowRight');
  await expect(item('customer')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown'); // name
  await page.keyboard.press('ArrowDown'); // address
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown'); // city
  await page.keyboard.press('ArrowDown'); // geo
  await page.keyboard.press('ArrowRight');
  await expect(item('lat')).toContainText('38.88');
  await expect(tree.getByText('… 20 more not shown')).toHaveCount(0);
});

test('errors show at their line and in the console', async ({ page }) => {
  await open(page, 'errors');
  const row = results(page).getByRole('button', { name: /^Line 7, error: TypeError/ });
  await expect(row).toBeVisible();
  await expect(page.locator('.cm-errorLine')).toHaveCount(1);
  await page.getByRole('tab', { name: /Console/ }).click();
  const panel = page.getByRole('tabpanel');
  const summary = panel.locator('summary', { hasText: /TypeError: Cannot read properties/ });
  await expect(summary).toBeVisible();
  await summary.click();
  // The user's frames only, under the user's file name.
  await expect(panel.getByText('at domain (scratch.ts:7:16)')).toBeVisible();
  await expect(panel.getByText(/harness|node:internal|file:/)).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText(/with an error at line 7/);
});

test('a syntax error says so and nothing runs', async ({ page }) => {
  await page.goto('/?snippet=syntax');
  await expect(page.getByRole('status')).toHaveText(/Syntax error/);
  const row = results(page).getByRole('button', { name: /SyntaxError/ });
  await expect(row).toBeVisible();
  // Current, so never dimmed, and readable in full in the inspector.
  await expect(row.locator('xpath=..')).not.toHaveAttribute('data-outdated');
  await row.click();
  await expect(page.getByRole('tabpanel')).toContainText('Line 3');
  await expect(page.getByRole('tabpanel')).toContainText(/SyntaxError: Expected `,` or `\)`/);
});

test('a runaway loop is stopped by the timeout', async ({ page }) => {
  await open(page, 'runaway');
  await expect(page.getByRole('status')).toHaveText(/still running after 1500 ms/);
});

test('console output keeps its line and tone', async ({ page }) => {
  await open(page, 'console');
  await page.getByRole('tab', { name: /Console/ }).click();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('button', { name: 'Go to line 2' })).toBeVisible();
  await expect(panel.locator('[data-tone="warning"]').first()).toContainText('careful');
  await panel.getByRole('button', { name: 'Go to line 5' }).click();
  await expect(page.locator('.cm-activeLine')).toContainText('console.error');
  // A console result opens in the inspector like a value does.
  await results(page).locator('[data-line="2"]').click();
  await expect(page.getByRole('tabpanel')).toContainText('console.log');
  await expect(page.getByRole('tree')).toContainText('"plain log"');
});

test('code with no recording is said plainly and old results dim', async ({ page }) => {
  await open(page, 'welcome');
  await page.locator('.cm-content').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' 1');
  await expect(page.getByRole('status')).toHaveText(/no recording/);
  await expect(results(page).locator('li[data-outdated]').first()).toBeVisible();
});

test('Stop is only enabled while a run is going, and live and manual switch', async ({ page }) => {
  await open(page, 'welcome');
  await expect(page.getByRole('button', { name: 'Stop' })).toBeDisabled();
  await page.getByRole('radio', { name: 'Manual' }).check();
  await expect(page.getByRole('contentinfo')).toContainText('Manual');
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.getByRole('status')).toHaveText(/Finished/);
  // An edit in manual mode runs nothing, and says the results are from before it.
  await page.locator('.cm-content').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' ');
  await expect(page.getByRole('status')).toHaveText(/Edited since the last run/);
  await expect(results(page).locator('li[data-outdated]').first()).toBeVisible();
});

test('targets stacked line by line are at least 24px tall (WCAG 2.5.8)', async ({ page }) => {
  await open(page, 'inspect');
  await results(page).locator('[data-line="9"]').click();
  const heights = await page
    .locator('[data-line], [role="treeitem"], .cm-logpoints .cm-gutterElement')
    .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().height).filter((h) => h > 0));
  expect(heights.length).toBeGreaterThan(10);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(24);
});

test('headings start at one top-level heading naming the window', async ({ page }) => {
  await open(page, 'inspect');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/: scratch\.ts$/);
  await results(page).locator('[data-line="9"]').click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Line 9');
});

test('Tab into the editor says how to leave, in plain ink even after a failed run', async ({
  page,
}) => {
  await open(page, 'errors');
  const status = page.locator('footer [role="status"]');
  await expect(status).toHaveAttribute('data-tone', 'error');
  await page.getByRole('button', { name: 'Run', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeFocused();
  await expect(status).toHaveText('Tab indents. To leave the editor, press Escape, then Tab.');
  await expect(status).toHaveAttribute('data-tone', 'plain');
  // Escape is part of the way out, so the hint stays; any other key brings the run back.
  await page.keyboard.press('Escape');
  await expect(status).toHaveText(/Tab indents/);
  await page.keyboard.press('ArrowDown');
  await expect(status).toHaveText(/error at line 7/);
  // Switching tabs with Ctrl+Tab is not a Tab into the editor.
  await page.keyboard.press('ControlOrMeta+T');
  await page.keyboard.press('Control+Tab');
  await expect(page.getByRole('textbox', { name: /Code editor/ })).toBeFocused();
  await expect(status).not.toHaveText(/Tab indents/);
});
