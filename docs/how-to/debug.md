# How to debug Jolt

Pick the smallest setup that shows the bug. Work down this list.

## 1. Ask the engine with the CLI

The `jolt` command runs a file through the same Rust engine as the app, with no window. It is the quickest way to tell an engine bug from a UI bug. Options are in the [CLI reference](../reference/cli.md).

```bash
cargo run -p jolt-cli -- run scratch.ts
```

When it works, it prints the file's listing, one line of code with its result beside it. Add `--json` to see every protocol event as one JSON line ([protocol reference](../reference/protocol.md)). If it says no runtime was found, run `cargo run -p jolt-cli -- runtimes` to see what Jolt detects.

## 2. Run the frontend alone in a browser

```bash
cd apps/desktop
pnpm dev:web
```

This starts Vite on `http://localhost:1420`. In a browser there is no Rust side, so `loadIpc` in `src/ipc/index.ts` picks the preview implementation (`src/ipc/preview.ts`). It does not run your code. It replays runs recorded from the real engine (`src/ipc/fixtures/recordings.json`). Two URL parameters are read:

- `?snippet=<name>` opens one recording, for example `http://localhost:1420/?snippet=runaway`. The names are the files in `apps/desktop/fixtures/snippets/`.
- `?runtimes=none` starts as if no runtime were installed, to see the empty states.

Use the browser's own developer tools here. If a bug shows in the browser, it is in `apps/desktop/src/`. If it only shows in the app, suspect `src/ipc/tauri.ts` or Rust.

## 3. Run the desktop app

```bash
cd apps/desktop
pnpm dev
```

The first start compiles the Rust side and takes a few minutes. Rust errors and anything the Rust code prints appear in this terminal. In this development build, right-click in the window and choose Inspect to open the web inspector. If the menu entry is missing, see the Tauri documentation for enabling devtools.

## 4. Read a failing check

`pnpm verify` prints a table. Every check writes its complete output to `target/verify/<check>.log`, named after the row, so open the log of the row that says FAIL.

## 5. Read a failing Playwright test

The end-to-end tests in `apps/desktop/e2e/` run against the browser preview. A failed test keeps a trace in `apps/desktop/test-results/`.

```bash
cd apps/desktop
pnpm e2e
pnpm exec playwright show-trace test-results/<test-folder>/trace.zip
```

The trace viewer shows each step, a snapshot of the page and the console. Add `--project=chromium` to `pnpm e2e` to run one browser only.

## 6. Run one test

```bash
# one Rust test, by name (a part of the name is enough)
cargo test -p jolt-core --test session a_runaway_loop

# one Vitest file
cd apps/desktop
pnpm exec vitest run src/state/controller.test.ts
```

Rust prints `test result: ok. 1 passed`. Vitest prints the file with its test count.
