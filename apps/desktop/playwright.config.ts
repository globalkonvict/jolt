// playwright.config.ts: end-to-end tests of the main flows in browser-preview mode.
//
// Why it exists: BUILD_BRIEF section 10 asks for Playwright over browser-preview
// mode with accessibility checks. WebKit runs too, because macOS and Linux
// ship the app in a WebKit webview; Chromium stands in for Windows' WebView2.
// Talks to: `pnpm dev:web` (started here) and the tests in `e2e/`.
import { defineConfig, devices } from '@playwright/test';

// Each git worktree can run its own preview server, so parallel branches test their own code.
const port = Number(process.env.E2E_PORT ?? 1420);
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: true,
  reporter: [['list']],
  use: { baseURL: url, trace: 'retain-on-failure' },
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
    command: `pnpm dev:web --port ${port}`,
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
