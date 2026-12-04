// app.ts: helpers shared by the end-to-end tests.
//
// Why it exists: every flow opens a recorded snippet, waits for its run and
// checks accessibility the same way.
// Talks to: Playwright and axe-core.

import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/**
 * Opens a recorded snippet in browser-preview mode and waits for its run to end.
 * @param page the page
 * @param snippet a name from `fixtures/snippets`, without extension
 */
export async function open(page: Page, snippet = 'welcome'): Promise<void> {
  await page.goto(`/?snippet=${snippet}`);
  await expect(page.getByRole('status')).not.toHaveText(/Ready|Starting|Running/);
}

/**
 * Fails with the list of WCAG A and AA violations axe finds on the page.
 * @param page the page
 */
export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}
