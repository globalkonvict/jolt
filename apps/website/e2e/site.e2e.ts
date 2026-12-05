// site.e2e.ts: the built website is accessible, readable without JavaScript, and its demo runs.
//
// Why it exists: BUILD_BRIEF section 12 (WCAG 2.2 AA, content without
// JavaScript, the demo from the real frontend). Lighthouse covers scores and
// layout shift; these cover what it does not, on every kind of page.
// Talks to: the site served by `scripts/serve-dist.mjs`, and axe-core.

import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** One page of each kind: landing, docs, generated docs, Astro pages, contributor docs, 404. */
const PAGES = [
  '/',
  '/docs/',
  '/docs/using/',
  '/docs/settings/',
  '/features/',
  '/compare/',
  '/download/',
  '/changelog/',
  '/roadmap/',
  '/contribute/',
  '/contribute/add-a-theme/',
  '/no-such-page/',
];

async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

for (const colorScheme of ['dark', 'light'] as const) {
  for (const path of PAGES) {
    test(`${path} passes axe (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expectAccessible(page);
    });
  }
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the landing page shows its title, figures, listings and links', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Type a line. Its result appears beside it.',
    );
    await expect(page.getByRole('img', { name: /^The Jolt window/ })).toBeVisible();
    await expect(page.locator('.part .listing tbody tr').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Try it in this page' })).toHaveAttribute(
      'href',
      '/demo/',
    );
  });

  test('a docs page shows its text and its sidebar', async ({ page }) => {
    await page.goto('/docs/using/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.sl-markdown-content p').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Troubleshooting' }).first()).toBeVisible();
  });
});

test.describe('the demo', () => {
  test('on a wide screen, opens the real app in place of Figure 1', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('link', { name: 'Try it in this page' }).click();
    const app = page.frameLocator('iframe[title="Jolt, running in this page"]');
    await expect(app.getByText('Browser preview: replaying recorded runs')).toBeVisible();
    await expect(app.getByText('"HELLO, WORLD"')).toBeVisible();
    await expect(page.getByText('Figure 1, running.')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('on a narrow screen, opens the demo page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('link', { name: 'Try it in this page' }).click();
    await expect(page).toHaveURL(/\/demo\/$/);
    await expect(page.getByText('Browser preview: replaying recorded runs')).toBeVisible();
  });
});
