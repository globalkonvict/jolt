---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0019: Drive the desktop smoke test with tauri-driver and a dependency-free WebDriver client

## Context and Problem Statement

BUILD_BRIEF section 10 asks for a desktop smoke test "where the host supports WebDriver for Tauri": launch the built app, run a snippet and assert on the result; otherwise record SKIPPED with the reason. `tauri-driver` exists for Linux (WebKitWebDriver) and Windows (Edge WebDriver). macOS has no WebDriver for WKWebView. In 2026 Tauri also documents an "embedded" route that works on macOS: the app itself runs a WebDriver server through the `tauri-plugin-wdio-webdriver` crate, driven by WebdriverIO's `@wdio/tauri-service`.

## Decision Drivers

- The smoke test must test the real app, not the browser preview.
- Smallest correct solution; no dependency for a few HTTP calls (section 9.3).
- The shipped app must not contain a WebDriver server.
- Every check either runs or says plainly why not.

## Considered Options

- `tauri-driver` on Linux and Windows, spoken to with plain `fetch`; SKIPPED on macOS.
- WebdriverIO with `@wdio/tauri-service` and the embedded `tauri-plugin-wdio-webdriver`, on all three systems.
- No smoke test until release time (M8).

## Decision Outcome

Chosen option: `tauri-driver` with a plain-`fetch` client (`scripts/desktop-smoke.mjs`, about 100 lines, no packages). It builds a debug app, opens a WebDriver session, waits for `"HELLO, WORLD"` beside line 3 of the welcome snippet, and closes the app. CI installs `tauri-driver` on Linux and Windows and runs `pnpm verify` under `xvfb-run` on Linux.

The embedded route was not taken because, on 2026-12-04, `tauri-plugin-wdio-webdriver` and `tauri-plugin-wdio` were only published as `2.0.0-next.1` prereleases, and they would add a WebDriver server to the app binary behind a feature flag plus about a dozen WebdriverIO packages.

### Consequences

- Good, because the real app is tested on Linux and Windows with no new dependency.
- Bad, because on macOS, the development machine for this run, the row is SKIPPED, so the smoke test first runs in CI. Until then it is written but not run.
- Revisit when the embedded plugins reach a stable release (`docs/ROADMAP.md`).

### Confirmation

`pnpm verify` shows `test: desktop smoke` as SKIPPED on macOS with this ADR in the reason, and runs it on Linux and Windows CI.
