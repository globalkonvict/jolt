# Platform webview differences

Jolt's window is drawn by the webview the operating system already has, so the same HTML and CSS run on three different engines. This page lists what differs and how Jolt keeps the window the same on all of them.

Your code never runs in the webview. It runs in Node.js, Bun or Deno in a separate process ([architecture](ARCHITECTURE.md)), so these differences change how the window looks, never what your code returns.

## The three engines

| Platform | Webview                 | Engine   | How it is updated                                                                                                                                            |
| -------- | ----------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| macOS    | WKWebView               | WebKit   | With macOS: the engine matches the Safari version of that macOS release.                                                                                     |
| Windows  | Microsoft Edge WebView2 | Chromium | Updates itself (the "evergreen" runtime). It is part of Windows 10 (April 2018 and later) and Windows 11; on older systems, the Jolt installer downloads it. |
| Linux    | WebKitGTK 4.1           | WebKit   | With the distribution's packages, so its version depends on the distribution and its age.                                                                    |

Two engine families, then: WebKit on macOS and Linux, Chromium on Windows.

## What differs, and what Jolt does about it

| Difference                                                                                                                                          | What Jolt does                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Built-in controls look different: the arrow of a `<select>`, sliders, progress bars, the marker of `<details>`, the clear button of a search field. | Jolt draws these itself from the design tokens, with each engine's pseudo-elements where needed (`::-webkit-slider-thumb`, `::-webkit-progress-value` and others). See `TopStrip.module.css`, `Inspector.module.css` and `Onboarding.module.css`. |
| Default focus rings and placeholder colours differ, and some fail contrast.                                                                         | Focus outlines and placeholder colours are set explicitly in `styles/global.css`, so they meet WCAG AA in both themes on every engine.                                                                                                            |
| Fonts: each system has different defaults.                                                                                                          | Jolt bundles its fonts (Atkinson Hyperlegible, ADR 0018), so text is the same everywhere and nothing is fetched from the network.                                                                                                                 |
| In WebKit, clicking a button does not give it keyboard focus. In Chromium it does.                                                                  | Focus is moved in code where it matters (after Remove in the packages panel, after closing a sheet), not left to the click. The end-to-end tests drive these paths from the keyboard.                                                             |
| WebKitGTK on an old Linux distribution can lag years behind.                                                                                        | The interface uses only CSS and JavaScript that WebKit and Chromium have both supported for years. The support matrix names the oldest distributions.                                                                                             |
| WebDriver, for automated tests of the real app, exists for WebView2 and WebKitGTK but not for WKWebView.                                            | The desktop smoke test runs on Windows and Linux in CI and says SKIPPED on macOS (ADR 0019).                                                                                                                                                      |

## How this is tested

The end-to-end tests (`apps/desktop/e2e/`) run every scenario twice, in Playwright's Chromium (standing in for WebView2) and its WebKit (standing in for WKWebView and WebKitGTK), with accessibility checks in both (`apps/desktop/playwright.config.ts`). They use browser-preview mode, so they need no Rust build. The screenshots in `docs/screenshots/` are taken the same way.

These stand-ins are close, but not identical to the real webviews. Before a release, open the built app on each platform and run the [release checklist](../how-to/cut-a-release.md).

## Read next

- [Support matrix](../SUPPORT_MATRIX.md): operating system versions.
- [Security model](security.md): what the window may and may not do.
- The browser pane, a frame for DOM and CSS experiments, is deferred until frame isolation is proven on all three webviews ([ROADMAP](../ROADMAP.md)).
