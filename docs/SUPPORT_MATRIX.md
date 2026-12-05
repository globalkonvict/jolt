# Support matrix

Where Jolt runs, and which runtimes it runs your code in. "Tested" means checked on a real machine in this project; "supported" means it should work from the upstream requirements, and a bug there is a bug to fix.

## Operating systems

| System  | Supported                                                                                  | Webview                                         | Tested                                                          |
| ------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------- | --------------------------------------------------------------- |
| macOS   | 13 Ventura or later, Apple silicon and Intel                                               | WKWebView, the version of the system's Safari   | macOS 27, Apple silicon (the build machine, `docs/STACK.md`)    |
| Windows | 10 (version 1803 or later) and 11, x64                                                     | Microsoft Edge WebView2, updated by Windows     | `pnpm verify` in CI (`windows-latest`); the app not yet by hand |
| Linux   | Ubuntu 22.04, Debian 12, a current Fedora, or another distribution with WebKitGTK 4.1, x64 | WebKitGTK 4.1, from the distribution's packages | `pnpm verify` in CI (`ubuntu-latest`); the app not yet by hand  |

Why these floors:

- **macOS 13.** The window is built for Safari 16 (`build.target` in `apps/desktop/vite.config.ts`), which macOS 13 includes. The installer refuses older versions (`bundle.macOS.minimumSystemVersion` in `tauri.conf.json`).
- **Windows 10.** WebView2 comes with Windows 10 (April 2018 update and later) and Windows 11; on older builds of Windows 10, the installer downloads it. Microsoft stopped updating WebView2 on Windows 7 and 8 at version 109, older than the Chromium 110 the window is built for.
- **Linux.** Tauri 2 needs WebKitGTK 4.1, which these distributions ship. Keep it updated: WebKitGTK gets its fixes through the distribution's updates. Linux needs these system packages, which need administrator rights:

  ```sh
  # Debian, Ubuntu
  sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
  # Fedora
  sudo dnf install webkit2gtk4.1 gtk3
  ```

How the engines differ, and how Jolt copes: [Platform webview differences](architecture/webview-differences.md).

## Runtimes

Your code runs in a runtime already on the computer ([why](architecture/no-bundled-runtime.md)). You need at least one.

| Runtime | Minimum | Tested | Notes                                                                                            |
| ------- | ------- | ------ | ------------------------------------------------------------------------------------------------ |
| Node.js | 22.12   | 26.9.0 | Without any runtime, Jolt offers to download the current Node.js LTS for itself only (ADR 0022). |
| Bun     | 1.2     | 1.4.2  |                                                                                                  |
| Deno    | 2.0     | 2.9.8  | Runs with all permissions unless you limit them in Settings (ADR 0024).                          |

Minimums are explained in [ADR 0009](adr/0009-minimum-runtime-versions.md). An older version appears in the runtime list as unsupported, with the reason, and is never used. The conformance tests run the same snippets on every installed runtime (`pnpm verify`).

Version managers Jolt finds without help: nvm, fnm, Volta, asdf, mise, n, Homebrew, nvm-windows, Scoop, Chocolatey and the official installers. In a project folder, Jolt uses the version the project asks for (`.nvmrc`, `.node-version`, `.tool-versions`, `package.json` `engines` or Volta).

## Building Jolt

To build from source you need Rust (the version in `rust-toolchain.toml`), Node.js 22.12 or later, pnpm, and Tauri's system prerequisites for your platform. [CONTRIBUTING.md](../CONTRIBUTING.md) has the list.
