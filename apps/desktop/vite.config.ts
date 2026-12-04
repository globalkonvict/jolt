// vite.config.ts: builds the frontend and runs its unit tests (Vitest reads this file too).
//
// Why it exists: one config for `pnpm dev:web` (the browser-preview mode on port
// 1420, which `tauri dev` also loads), `pnpm build` and `pnpm test`.
// Talks to: Vite, @vitejs/plugin-react and Vitest.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    // The oldest webviews Jolt supports: Safari 16 (macOS 13) and WebView2 (Chromium).
    target: ['safari16', 'chrome110'],
    // Release builds carry no source maps, so the bundle budget measures shipped code only.
    sourcemap: false,
    // Lists each chunk's static imports, so scripts/check-budgets.mjs can measure the initial load.
    manifest: true,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // Not logic: the entry point, the Tauri adapter (needs a real window, covered by the
      // desktop smoke test), test helpers and recorded fixtures.
      exclude: ['src/main.tsx', 'src/ipc/tauri.ts', 'src/test/**', 'src/**/*.test.{ts,tsx}'],
      reporter: ['text-summary', 'json-summary'],
    },
  },
});
