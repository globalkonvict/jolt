---
title: Using Jolt
description: A tour of Jolt's everyday features, from inline results and the inspector to packages, project mode, and the jolt command.
---

## Results beside your code

Jolt opens with two panes: the code editor on the left and results on the right, each aligned with the line that produced it. JavaScript, TypeScript, JSX, and TSX work with no configuration, including top-level `await`, ESM `import`, and CommonJS `require`.

Every top-level expression statement reports its value, and promises appear once they settle. By default, Jolt runs in live mode shortly after you stop typing (300 ms). Switch between live and manual mode with Cmd+Shift+M (Ctrl+Shift+M on Windows and Linux), or run manually at any time with Cmd+Enter (Ctrl+Enter on Windows and Linux). Results from before your last edit are marked as outdated, and late results from an earlier run are dropped.

## Inside functions and loops (`//?`)

End any line with `//?` to report its value at any depth, such as inside a function or a loop. In a loop, Jolt records each iteration up to the per-line cap (default 100 values; the rest are counted) and shows a count badge (`×N`) beside the line.

You can also press F9 (or click the gutter) to add or remove a logpoint on a line without editing the code.

## The inspector and its viewers

Click any result—or press Esc, then Tab, move with `Up` and `Down`, and press `Enter`—to open it in the inspector.

The inspector displays expandable trees for objects, arrays, `Map`, `Set`, `Date`, `RegExp`, `Error`, `Promise`, typed arrays, `BigInt`, `Symbol`, functions, class instances, and circular references. Large values are truncated with lazy expansion. For lines that produced multiple values in a loop, use **Previous value** and **Next value** to step through the recorded values.

Depending on the value, you can switch between four viewers:

- **Tree:** expandable property tree.
- **Table:** row-and-column view for arrays of objects.
- **JSON:** JSON tree view.
- **Response:** status, headers, and body for `fetch` responses (read from a copy so your code can still read the body).

## The console

Open or hide the bottom panel with Cmd+J (Ctrl+J on Windows and Linux). The **Console** tab shows `console.*` output with the line number each message came from; clicking the line number jumps to that line. It supports `console.table`, `console.group`, `console.time`, `console.count`, and `console.assert`.

## Errors

Syntax errors prevent the run and mark the offending line in red. Uncaught runtime errors appear inline on the line that threw them and in the console, with stack traces mapped back to your original lines.

## Stopping runaway code

Each run executes in a fresh child process of your chosen runtime. Click **Stop** or press Cmd+. (Ctrl+. on Windows and Linux) to stop a run immediately; Jolt kills the entire process group, including any child processes your code started.

A configurable time limit (default 5000 ms) stops your code automatically if it has not finished by then: a loop that never ends, or a top-level `await` on a promise that never settles. Output flood protection also stops a run if it writes output faster than Jolt can display it (more than 4 MiB in one second).

The limit ends when your code finishes. Timers it started, such as a `setInterval`, keep running and reporting after that, until the next run, **Stop**, or closing the tab. The `jolt` command is different: its time limit covers timers too.

## Runtimes per tab

Each tab displays its active runtime and version and can use Node.js, Bun, or Deno independently. Switching a tab's runtime re-runs that tab. You can set the default runtime for new tabs in [Settings](/docs/settings/).

## Compare runtimes

Run **Compare runtimes…** from the command palette or the Run menu to execute the current tab on up to three installed runtimes side by side. Lines where the runtimes disagree are marked, and the inspector shows each runtime's result in full.

## Benchmark selections

To compare the speed of two or more pieces of code, select each one by holding Cmd while dragging (`Ctrl` on Windows and Linux), or select with the keyboard and press Cmd+Shift+B (Ctrl+Shift+B on Windows and Linux) to keep each selection. Then run **Benchmark selections**.

The tab's code runs once first as setup, and each synchronous selection runs in a loop after a warm-up. Jolt reports operations per second, the margin of error, and how each selection compares to the fastest.

## npm packages

When your code imports a bare package that is not installed, Jolt flags the import and offers to install it from the console bar or the **Packages** panel. You can also enable automatic installs (after a two-second pause in typing) in [Settings](/docs/settings/).

Packages install into Jolt's own folder using npm or Bun—never globally and never into your project. Lifecycle install scripts are off by default. Use the **Packages** panel to add packages (including version ranges such as `zod@3`), update them, or remove them.

## Project mode

Press Cmd+O (Ctrl+O on Windows and Linux) to open a folder as the working directory. Relative imports, the project's `node_modules`, and the project's requested runtime version (`.nvmrc`, `.node-version`, `.tool-versions`, `package.json` `engines`, or Volta) apply automatically. Jolt never modifies a project folder unless you explicitly ask.

## The terminal

Press `` Ctrl+` `` (on every platform) to open a terminal in the bottom panel, beside the console, inspector and packages. It runs your login shell, or the one you pick in its toolbar, in the tab's project folder or your home folder. The shell keeps its keys, Escape and Tab included; `` Ctrl+` `` takes you back to the code. Its font size, cursor, scrollback and screen reader support are in [Settings](/docs/settings/).

## Environment variables and Deno permissions

Set environment variables for the current tab with Cmd+Shift+E (Ctrl+Shift+E on Windows and Linux). For variables every tab gets, run **Environment variables for every tab…** from the command palette. You can also attach a `.env` file to a tab, which is read before each run. Variables are stored locally (mode 0600) and never logged; tab variables override `.env` files, which override global variables.

For Deno tabs, [Settings](/docs/settings/) provides permission switches for reading files, writing files, network access, environment variables, running programs, system information, FFI, and web imports. Turning a switch off makes that action fail with a `NotCapable` error instead of prompting; Jolt's own folders and the open project folder stay readable so code can run.

## Snippets and files

Jolt supports multiple tabs and restores your session on restart. Rename a tab with F2 (or double-click) using a `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, or `.mts` extension.

Save a tab as a snippet with Cmd+Shift+S (Ctrl+Shift+S on Windows and Linux), or open the snippets library with Cmd+Shift+O (Ctrl+Shift+O on Windows and Linux) to search, preview, insert, import, or export snippets. Snippets are plain files stored in a folder you can configure and keep in git.

## Formatting

Format the active tab from the Edit menu or with Option+Shift+F on macOS (`Alt+Shift+F` on Windows and Linux), or turn on format on save (Cmd+S (Ctrl+S on Windows and Linux)) in [Settings](/docs/settings/). In project mode, Jolt uses the project's Prettier or Biome when a config and the tool are installed; otherwise it uses your formatting settings.

## Themes

Dark, light, and follow-system themes are included. To add a custom theme, drop a Jolt or VS Code colour theme (`.json`, up to 256 KB) into the themes folder and click **Reload themes** in [Settings](/docs/settings/).

## The command palette

Press Cmd+Shift+P (Ctrl+Shift+P on Windows and Linux) (or Cmd+K / `Ctrl+K`), or click **Commands** at the right end of the status line, to open the command palette and run any command by name or keyword. Each row shows every shortcut the command has.

To find a command by its shortcut, type the shortcut: `cmd s`, `⌘S`, `ctrl+shift+p` and `f9` all work, in macOS symbols or in Ctrl, Alt and Shift words.

Run **Change theme…** to list the themes: the system's, the built-in ones, then yours. Up and Down preview each theme on the whole window. Enter keeps it, and Escape goes back to the theme you had.

Press F1 or see [Keyboard shortcuts](/docs/shortcuts/) for the full shortcut list.

## The `jolt` command

The `jolt` CLI runs a JavaScript or TypeScript file through the same engine in a terminal and prints each line's result beside the code:

```sh
jolt run scratch.ts
```

Options for `jolt run`:

- `--runtime <node|bun|deno>`: choose the runtime (default: the first supported runtime found in the order Node.js, Bun, Deno).
- `--timeout <ms>`: stop the run after this many milliseconds, timers included (default: 5000).
- `--json`: print each event as a newline-delimited JSON line as it happens.

Run `jolt runtimes [--json]` to list all detected Node.js, Bun, and Deno installations and see whether they meet the minimum versions.
