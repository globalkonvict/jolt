// playwright.config.ts: end-to-end tests of the main flows in browser-preview mode.
//
// Why it exists: BUILD_BRIEF section 10 asks for Playwright over browser-preview
// mode with accessibility checks. WebKit runs too, because macOS and Linux
// ship the app in a WebKit webview; Chromium stands in for Windows' WebView2.
// Talks to: `pnpm dev:web` (started here) and the tests in `e2e/`.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:1420', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1200, height: 760 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1200, height: 760 } },
    },
  ],
  webServer: {
    command: 'pnpm dev:web',
    url: 'http://localhost:1420',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
