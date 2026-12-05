// playwright.config.ts: end-to-end checks of the built website.
//
// Why it exists: BUILD_BRIEF section 12 asks for WCAG 2.2 AA, content that works
// without JavaScript, and a demo built from the real frontend. These tests check
// all three against `dist`, served with its real headers. `pnpm verify --full`
// runs them after building the site.
// Talks to: `scripts/serve-dist.mjs` (started here) and the tests in `e2e/`.
import { defineConfig, devices } from '@playwright/test';

const PORT = 4322;

export default defineConfig({
  testDir: 'e2e',
  // `.e2e.ts`, not `.spec.ts`, so Vitest does not pick these up.
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  forbidOnly: true,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `node scripts/serve-dist.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
  },
});
