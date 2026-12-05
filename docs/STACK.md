# Stack and toolchain

Resolved versions, checked on the build machine. The brief says to verify fast-moving tools instead of trusting memory (BUILD_BRIEF section 0, rule 4); this file is the record. Update it whenever a version changes.

## Build machine

| Item           | Value                              |
| -------------- | ---------------------------------- |
| OS             | macOS 27.0.1 (build 26A434), arm64 |
| CPU and memory | Apple M4, 16 GB                    |
| Checked on     | 2026-12-04                         |

## Toolchain preflight (milestone M0)

| Tool                                | Version                                                                                                                                                                | Source                                                                                                                       | Status                                                                                                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rust (`rustc`, `cargo`)             | 1.100.1                                                                                                                                                                | Official rustup, installed for this build into `~/.rustup` and `~/.cargo` with `--no-modify-path` (shell profiles untouched) | OK. Pinned in `rust-toolchain.toml`. Add `~/.cargo/bin` to `PATH` to use it from a new shell.                                                                                                                                   |
| rustfmt, clippy, llvm-tools-preview | from the pinned toolchain                                                                                                                                              | rustup components                                                                                                            | OK                                                                                                                                                                                                                              |
| Node.js                             | 26.9.0                                                                                                                                                                 | already installed                                                                                                            | OK. `.node-version` pins major 26 for CI; minimum for development is 22.12 (`package.json` engines).                                                                                                                            |
| npm                                 | 11.19.1                                                                                                                                                                | ships with Node                                                                                                              | OK                                                                                                                                                                                                                              |
| pnpm                                | 12.25.1                                                                                                                                                                | already installed                                                                                                            | OK. Pinned by `packageManager` in `package.json`.                                                                                                                                                                               |
| Bun                                 | 1.4.2                                                                                                                                                                  | already installed (`~/.bun/bin`)                                                                                             | OK                                                                                                                                                                                                                              |
| Deno                                | 2.9.8                                                                                                                                                                  | Homebrew, installed for this build so the harness can be tested on all three runtimes                                        | OK. Remove with `brew uninstall deno` if unwanted.                                                                                                                                                                              |
| Tauri prerequisites (macOS)         | Xcode Command Line Tools at `/Library/Developer/CommandLineTools` (xcode-select 2418); system WKWebView                                                                | already installed                                                                                                            | OK. No administrator step needed on this host. Linux needs WebKitGTK packages (listed in `docs/SUPPORT_MATRIX.md`; CI installs the build packages, `.github/workflows/ci.yml`).                                                 |
| Playwright browsers                 | chromium 1255, chromium headless shell 1255, firefox 1572, webkit 2388 in `~/Library/Caches/ms-playwright`                                                             | already installed                                                                                                            | Present. `@playwright/test` 1.65.2 (added in M2) expects these revisions.                                                                                                                                                       |
| cargo-deny                          | 0.22.3                                                                                                                                                                 | Homebrew bottle                                                                                                              | OK                                                                                                                                                                                                                              |
| cargo-llvm-cov                      | 0.9.2                                                                                                                                                                  | Homebrew bottle                                                                                                              | OK                                                                                                                                                                                                                              |
| actionlint                          | 1.7.12                                                                                                                                                                 | Homebrew bottle                                                                                                              | OK                                                                                                                                                                                                                              |
| git                                 | 2.55.0                                                                                                                                                                 | system                                                                                                                       | OK. Hooks path set to `.githooks` by `pnpm install`.                                                                                                                                                                            |
| `agy`                               | 1.5.24                                                                                                                                                                 | already installed and authenticated                                                                                          | OK. Smoke test passed; see `docs/ai/MODELS.md`.                                                                                                                                                                                 |
| Impeccable                          | 4.13.2 skills in `.claude/skills/impeccable` (project install, `npx impeccable install --project --providers=claude --no-hooks`); engine 0.1.36 in `~/.impeccable/bin` | npm package `impeccable`                                                                                                     | OK. A user-level 4.12.0 also exists; the project copy is the one used. Run with `IMPECCABLE_NO_TELEMETRY=1` because the CLI sends anonymous usage data by default.                                                              |
| Ponytail                            | 5.1.0 (Claude Code plugin, user scope)                                                                                                                                 | already installed                                                                                                            | OK. Commands: `/ponytail lite\|full\|ultra`, plus skills `ponytail-review`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `ponytail-help`. There is no `off` level; saying "stop ponytail" or "normal mode" turns it off. |

## Repository dependencies

### npm (development only)

| Package             | Version                      | Purpose                                                                                                          |
| ------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `@biomejs/biome`    | 2.6.10                       | Format and lint JS, TS, JSON, Markdown (ADR 0010)                                                                |
| `markdownlint-cli2` | 0.24.2 (markdownlint 0.42.2) | Markdown structure rules                                                                                         |
| `typescript`        | 6.0.3                        | Type-check scripts and packages. 7.0.2 is current, but TypeDoc 0.28.20 supports TypeScript up to 6.0 (ADR 0010). |
| `@types/node`       | 24.19.4                      | Node types for scripts                                                                                           |
| `typedoc`           | 0.28.20                      | TypeScript API reference (`docs: typedoc` in `pnpm verify`)                                                      |

### Rust crates

| Crate                      | Version  | Purpose                                                                   |
| -------------------------- | -------- | ------------------------------------------------------------------------- |
| `serde`, `serde_json`      | 1.x      | `product.json` and the protocol                                           |
| `oxc`                      | =0.161.0 | Parse, strip types, instrument, print with source maps (ADR 0003)         |
| `process-wrap`             | 11.0.0   | Process groups, Job objects and kill-on-drop for runners (ADR 0016)       |
| `ctrlc`                    | 3.5.2    | Ctrl+C in `jolt run` kills the runner's group (ADR 0016)                  |
| `ts-rs`                    | 12.0.1   | Generates `packages/protocol` from the Rust types (ADR 0015)              |
| `criterion` (dev only)     | 0.8.2    | Transform benchmark (`cargo bench -p jolt-transform`)                     |
| `dprint-plugin-typescript` | 0.103.1  | Built-in formatter (ADR 0008)                                             |
| `sha2`                     | 0.11.3   | Checks the managed Node.js download (ADR 0022)                            |
| `ureq`                     | 3.5.2    | Downloads the managed Node.js over HTTPS, OS certificate store (ADR 0022) |

### Desktop app

Rust, in `apps/desktop/src-tauri`:

| Crate                  | Version | Purpose                                                                                            |
| ---------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `tauri`                | 2.13.0  | Window, webview and IPC                                                                            |
| `tauri-build`          | 2.8.0   | Build script that embeds `tauri.conf.json`                                                         |
| `tauri-plugin-dialog`  | 2.9.0   | Native open and save dialogs, called from Rust only                                                |
| `tauri-plugin-updater` | 2.14.1  | Optional, off by default: the updater scaffold, compiled only with `--features updater` (ADR 0029) |

npm, shipped in the app (`apps/desktop/package.json`):

| Package                                              | Version | Purpose                                      |
| ---------------------------------------------------- | ------- | -------------------------------------------- |
| `react`, `react-dom`                                 | 19.3.1  | UI                                           |
| `@codemirror/*`, `@lezer/highlight`                  | 6.x     | Editor (view 6.44.2, state 6.7.6)            |
| `@tauri-apps/api`                                    | 2.13.0  | IPC from the window                          |
| `lucide-react`                                       | 1.87.0  | Icons (ISC)                                  |
| `@fontsource/atkinson-hyperlegible-mono` and `-next` | 5.3.0   | Bundled fonts, OFL-1.1 (ADR 0018)            |
| `@replit/codemirror-vim`                             | 6.4.0   | Vim keys, loaded only when the setting is on |

npm, development only: `vite` 8.4.1, `@vitejs/plugin-react` 6.3.1, `vitest` 5.1.2 with `@vitest/coverage-v8`, `jsdom` 31.0.1, `@testing-library/react` 16.3.3 and `user-event` 14.6.14, `@playwright/test` 1.65.2 (browsers chromium 1255 and webkit 2388, matching the installed ones), `@axe-core/playwright` 4.14.1 (MPL-2.0), `@tauri-apps/cli` 2.13.0, `@types/react` 19.3.3, `@types/react-dom` 19.3.0, `@types/node` 24.19.4, `typedoc` 0.28.20, `typescript` 6.0.3.

### Website

Every package is a development dependency: the site is static (ADR 0027). Building it needs Node.js 22.23.4 or newer.

| Package                                              | Version | Purpose                                                                               |
| ---------------------------------------------------- | ------- | ------------------------------------------------------------------------------------- |
| `astro`                                              | 7.4.14  | Static site build, fonts and images                                                   |
| `@astrojs/starlight`                                 | 0.43.2  | Docs pages, sidebar, search (Pagefind) and sitemap                                    |
| `sharp`                                              | 0.35.6  | Resizes screenshots to WebP at build time; its libvips binary is LGPL-3.0, build only |
| `@fontsource/atkinson-hyperlegible-mono` and `-next` | 5.3.0   | The app's fonts, OFL-1.1                                                              |
| `@astrojs/check`                                     | 0.9.12  | Type-checks `.astro` files (`typecheck: packages`)                                    |
| `lighthouse`                                         | 13.7.0  | The score gate in `pnpm verify --full` (Apache-2.0)                                   |

Also `vitest` 5.1.2, `typescript` 6.0.3, `@playwright/test` 1.65.2 and `@axe-core/playwright` 4.14.1 (MPL-2.0), as in the desktop app.

Linux builds need the WebKitGTK packages from <https://tauri.app/start/prerequisites/>; CI installs them (`.github/workflows/ci.yml`).

### Versions checked in M0 for the milestones that followed (2026-12-04, crates.io and npm)

A record of the M0 check; the tables above hold the versions in use.

| Package                    | Latest  | Planned use                       |
| -------------------------- | ------- | --------------------------------- |
| `oxc`                      | 0.161.0 | Transform (ADR 0003)              |
| `swc_core`                 | 85.2.1  | Compared in ADR 0003              |
| `dprint-plugin-typescript` | 0.103.1 | Formatter (ADR 0008, M3)          |
| `ts-rs`                    | 12.0.1  | Generating TS protocol types (M1) |
| `tauri`                    | 2.13.0  | Desktop shell (M2)                |
| `typedoc`                  | 0.28.20 | TS API reference (M1)             |
| `vitest`                   | 5.1.2   | Frontend unit tests (M2)          |
| `@playwright/test`         | 1.65.2  | Web end-to-end tests (M2)         |

### GitHub Actions (checked 2026-12-04)

`actions/checkout@v7`, `actions/setup-node@v7`, `pnpm/action-setup@v6`, `Swatinem/rust-cache@v2`, `taiki-e/install-action@v2`, `denoland/setup-deno@v2`, `oven-sh/setup-bun@v2`, `actions/upload-artifact@v7`. See `docs/reference/ci.md`.
