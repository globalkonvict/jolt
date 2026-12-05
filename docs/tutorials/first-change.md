# Your first change in 30 minutes

In this tutorial you make a small, real change to Jolt: the command palette will find "Show the console" when you type `logs`. On the way you install the project, run the window in your browser, write a test that fails, make it pass, run every check, and commit. You need no Rust or Tauri knowledge.

Before you start, install the tools in [CONTRIBUTING.md](../../CONTRIBUTING.md#what-you-need): Rust, Node.js 22.12 or newer, and pnpm. Tauri's system prerequisites are only needed for the desktop build, which this tutorial does not use, but `pnpm verify` builds Rust code, so Rust must be installed.

## 1. Install (5 minutes)

```sh
git clone <the repository URL> jolt
cd jolt
pnpm install
```

`pnpm install` downloads the JavaScript packages and installs a git hook that checks commit messages. It ends without errors.

## 2. Check that everything passes before you change anything (5 minutes)

```sh
pnpm verify
```

The first run compiles the Rust code, so it takes a few minutes. It prints a table with one row per check, then a summary:

```text
30 checks: 29 passed, 0 failed, 1 skipped
VERIFY: PASS
```

The counts may differ a little. A row says SKIPPED when it cannot run on your machine, with the reason; for example, the desktop smoke test cannot run on macOS, and the Bun and Deno rows skip when those runtimes are not installed. If a row says FAIL, open its log in `target/verify/` before going on: the problem is in your setup, not in your change.

If it says `cargo: command not found`, run `. "$HOME/.cargo/env"` and try again.

## 3. See the problem (5 minutes)

Start the window in your browser:

```sh
pnpm dev:web
```

Open <http://localhost:1420>. This is the real Jolt interface. It replays runs recorded from the real engine instead of running code, which is all this change needs.

Press Cmd+Shift+P (macOS) or Ctrl+Shift+P (Windows, Linux) to open the command palette, and type `logs`. The palette says:

```text
No command matches “logs”.
```

Someone looking for the console's output types `logs`, so the palette should find "Show the console". Leave the browser and `pnpm dev:web` running.

## 4. Write a test that fails (5 minutes)

Tests describe what Jolt should do, so write the test first. Open `apps/desktop/src/sheets/Sheets.test.tsx`. Inside `describe('sheets', () => {`, after the first test, add:

```tsx
it('the palette finds the console by "logs"', async () => {
  const { controller, user } = await renderWindow();
  act(() => controller.openSheet('palette'));
  await user.type(screen.getByRole('combobox', { name: strings.palette.title }), 'logs');
  expect(screen.getByRole('option', { name: /Show the console/ })).toBeTruthy();
});
```

`renderWindow` draws the whole window in a test, with a fake backend. The test opens the palette, types `logs`, and expects an option named "Show the console".

In a second terminal, run only this file:

```sh
cd apps/desktop
pnpm exec vitest run src/sheets/Sheets.test.tsx
```

It fails, which is what you want:

```text
× the palette finds the console by "logs"
TestingLibraryElementError: Unable to find an accessible element with the role "option" and name `/Show the console/`
```

## 5. Make it pass (3 minutes)

The palette searches each command's title and a few extra words. Both live in `apps/desktop/src/strings.ts`, the one file that holds all text the app shows. Open it and find `COMMAND_KEYWORDS` near the top. Add a line inside it:

```ts
'view.console': 'logs output',
```

`view.console` is the command's id; you can see it next to "Show the console" further down the same file, in `commands`. Run the test again:

```sh
pnpm exec vitest run src/sheets/Sheets.test.tsx
```

```text
Test Files  1 passed (1)
     Tests  4 passed (4)
```

Look at the browser: the page reloaded by itself. Open the palette, type `logs`, and "Show the console" is there. Press Enter and the console opens.

## 6. Run every check (5 minutes)

Go back to the repository root, format, and run the checks:

```sh
cd ../..
pnpm format
pnpm verify
```

`pnpm format` fixes layout in files you touched. `pnpm verify` must end with `VERIFY: PASS` again.

## 7. Commit (2 minutes)

Work on a branch, and write the message as a [Conventional Commit](https://www.conventionalcommits.org):

```sh
git switch -c feat/console-keywords
git add apps/desktop/src/strings.ts apps/desktop/src/sheets/Sheets.test.tsx
git commit -m "feat(desktop): find the console by typing logs"
```

The hook checks the message and prints `commit lint: 1 commit message(s) OK`. A message without a type, such as `added keywords`, is refused with the reason.

## What you learned

- All text the app shows lives in `apps/desktop/src/strings.ts`.
- `pnpm dev:web` runs the window in a browser, and `renderWindow` runs it in a test.
- A change comes with a test that fails without it.
- `pnpm verify` is the one command that says whether the repository is healthy.

## Where to go next

- [ARCHITECTURE.md](../architecture/ARCHITECTURE.md): how a keystroke becomes a result.
- The guides for the five places Jolt is built to grow: [a runtime](../how-to/add-a-runtime-adapter.md), [an output viewer](../how-to/add-an-output-viewer.md), [a theme](../how-to/add-a-theme.md), [a setting](../how-to/add-a-setting.md) and [a command](../how-to/add-a-command.md).
- [Debugging Jolt](../how-to/debug.md), when something does not behave.
