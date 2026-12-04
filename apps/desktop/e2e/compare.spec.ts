// compare.spec.ts: runtime compare in the browser preview, on the `compare`
// snippet recorded on Node.js, Bun and Deno.
//
// Why it exists: BUILD_BRIEF section 3.3 (runtime compare, MUST) and ADR 0024.
// The snippet differs on two lines: the runtime's own name (line 3) and Bun's
// wording of a TypeError (line 13).
// Talks to: the app at `pnpm dev:web`, through `app.ts`.

import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, open } from './app';

const palette = async (page: Page, command: string) => {
  await page.keyboard.press('ControlOrMeta+Shift+P');
  await page.getByRole('combobox', { name: 'Command palette' }).fill(command);
  await page.keyboard.press('Enter');
};

for (const colorScheme of ['dark', 'light'] as const) {
  test(`compare runs side by side and marks only the lines that differ (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await open(page, 'compare');
    await palette(page, 'compare runtimes');
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('checkbox', { name: /this tab’s runtime/ })).toBeDisabled();
    await sheet.getByRole('checkbox', { name: /^Bun/ }).check();
    await sheet.getByRole('checkbox', { name: /^Deno/ }).check();
    await expectAccessible(page);
    await sheet.getByRole('button', { name: 'Compare', exact: true }).click();
    await expect(page.getByText('2 lines differ')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^Line 13: .*The runtimes differ$/ }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /^Line 4: / })).not.toHaveAccessibleName(
      /differ/,
    );
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Stop comparing' }).click();
    await expect(page.getByText('2 lines differ')).toBeHidden();
    await expect(page.getByRole('button', { name: /^Line 3: "node"$/ })).toBeVisible();
  });
}
