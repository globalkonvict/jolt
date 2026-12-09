---
title: Features
description: Every feature built into Jolt, from inline results and runtime switching to packages, safety, and the CLI.
---

## Writing and running

### JavaScript, TypeScript, JSX, and TSX

Write JavaScript, TypeScript, JSX, or TSX with no build step or configuration. Rust parses, strips types, and instruments your code before running it, with support for top-level `await`, ESM `import`, and CommonJS `require`.

### Live and manual run modes

In Live mode, code runs automatically after a configurable pause (300 ms by default) when you stop typing. In Manual mode, code waits until you press Cmd+Enter (Ctrl+Enter on Windows and Linux), and you can switch modes with Cmd+Shift+M (Ctrl+Shift+M on Windows and Linux).

### Multiple tabs and session restore

Open multiple tabs, rename them with `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, or `.mts` extensions, and reopen closed tabs. Your open tabs and session are restored when you restart Jolt.

### Magic comments and logpoints

End any line with `//?` to report its expression value inside a function or loop, up to a configurable per-line cap (100 values by default). You can also toggle a logpoint on any line with F9 to report its value without editing your code.

### Snippets

Save tabs as plain `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, or `.mts` files in a user-visible folder that you can keep in git. Search, preview, insert at cursor, open in a new tab, import, and export snippets from the Snippets dialog.

### Code formatting

Format your code on demand with Option+Shift+F (Alt+Shift+F on Windows and Linux), or enable format on save in [Settings](/docs/settings/). Jolt uses its embedded formatter by default, or your project's Prettier or Biome in project mode when configured and installed.

## Seeing results

### Inline results beside your code

Each top-level expression's value appears in the results pane vertically aligned with the line that produced it. Syntax errors and uncaught runtime errors appear inline at the originating line with stack positions mapped back to your original code.

### Value inspector and rich viewers

Click any result, or navigate from the keyboard with Esc, then Tab, arrow keys, and Enter, to inspect it in detail. View expandable trees (for objects, arrays, maps, sets, dates, regular expressions, errors, settled promises, typed arrays, BigInt, symbols, functions, class instances, and circular references), a table view for arrays of objects, a JSON view, and an HTTP response viewer for `fetch` results.

### Value history

When a line executes multiple times, such as inside a loop, scrub through its recorded values in the inspector. Up to 100 values per line are recorded by default, and the rest are counted.

### Console panel

View `console.log` and other `console.*` output alongside the line number that produced it. The console supports `console.table`, `console.group`, `console.time`, `console.count`, and `console.assert`.

## Runtimes

### Node.js, Bun, and Deno per tab

Choose which installed runtime each tab uses from the top strip, where the runtime name and version are always visible. Switching a tab's runtime re-runs the tab.

### Automatic runtime detection

Jolt finds Node.js, Bun, and Deno on `PATH`, in common version manager and installer locations (nvm, fnm, Volta, asdf, mise, n, Homebrew, nvm-windows, Scoop, Chocolatey, and official installers), and via your login shell on macOS and Linux. You can also pin an exact executable path in [Settings](/docs/settings/).

### Managed Node.js download

If no supported runtime is installed, the onboarding screen offers to download the current Node.js LTS release from `https://nodejs.org` for Jolt only. The archive is verified against its SHA-256 checksum, requires no administrator rights, leaves `PATH` untouched, and can be removed from Settings at any time.

### Runtime compare

Run the same tab on up to three installed runtimes side by side. Lines where the runtimes disagree are marked, and the inspector shows each runtime's result in full.

### Micro-benchmarking

Select two or more pieces of synchronous code using Cmd-drag (Ctrl-drag on Windows and Linux) or Cmd+Shift+B (Ctrl+Shift+B on Windows and Linux) to compare their operations per second. Jolt runs a warm-up first and reports each selection's rate and margin of error.

### Deno permissions

Control Deno's permission flags (read, write, net, env, run, sys, ffi, and import) individually in [Settings](/docs/settings/). Turning a switch off makes that action fail with a `NotCapable` error instead of prompting.

## Packages and projects

### npm packages

Jolt detects bare imports of missing packages and offers to install them, or installs them automatically after two seconds without edits if enabled in [Settings](/docs/settings/). Packages are installed into Jolt's own data folder using npm or Bun—never globally and never into your project—and can be added, updated, or removed in the Packages panel.

### Project mode

Open a folder with Cmd+O (Ctrl+O on Windows and Linux) to run code with that folder as the working directory so relative imports and its `node_modules` resolve. Jolt reads `.nvmrc`, `.node-version`, `.tool-versions`, `package.json` `engines`, or Volta configuration to select the project's requested runtime version.

### Environment variables

Set environment variables globally for every tab, per tab, or by choosing a `.env` file to read before each run. Tab variables override `.env` file values, which override global variables, and values are stored locally and never logged.

## Safety and privacy

### Separate process per run

Every run executes in a fresh child process of your chosen runtime rather than inside the app's webview. A crash in user code never takes down Jolt, and stale results from earlier runs are dropped.

### Stop, timeout, and flood protection

Stop a running script at any time with Cmd+. (Ctrl+. on Windows and Linux) or the Stop button, which kills the entire process group. Runs also stop automatically if they exceed the configurable time limit (5,000 ms by default) or write output faster than 4 MiB per second.

### Private

Jolt has no accounts, collects no telemetry, and makes no network requests of its own. Network calls only happen when your code makes them, when you install packages, or when you choose to download managed Node.js.

### Install scripts off by default

Package lifecycle install scripts are disabled by default (`--ignore-scripts`). You can enable them in [Settings](/docs/settings/) if a package requires them.

## Comfort

### Themes and VS Code theme import

Use the built-in dark, light, or match-the-system themes, or drop your own Jolt or VS Code colour theme (`.json`) into the themes folder. VS Code themes that use `include` are refused, and semantic token colours are ignored.

### Editor preferences and Vim mode

Customize the code font (defaulting to bundled Atkinson Hyperlegible Mono), font size, tab width, line numbers, word wrap, and optional Vim keybindings in [Settings](/docs/settings/).

### Keyboard navigation and command palette

Reach every action from the command palette with Cmd+Shift+P or Cmd+K (Ctrl+Shift+P or Ctrl+K on Windows and Linux) or the **Commands** button in the status line, from the native menu bar, or via [keyboard shortcuts](/docs/shortcuts/). Type a shortcut such as `cmd s` in the palette to find its command, or run **Change theme…** to preview themes as you move through them. Navigate between the editor, results, and inspector with the keyboard, and zoom the window in or out with Cmd+=, Cmd+-, and Cmd+0 (Ctrl+=, Ctrl+-, and Ctrl+0 on Windows and Linux).

### Readable settings file

Settings changes apply immediately and are saved to `settings.json` in the app data folder. Only values that differ from defaults are written, so the file stays short and easy to edit by hand.

## The command line

### `jolt run <file>`

Run a JavaScript or TypeScript file in the terminal through the same transform and runtime engine as the desktop app. Prints line-by-line results, `console.*` output, and mapped errors, or streams newline-delimited JSON events with `--json`.

### `jolt runtimes`

List every detected Node.js, Bun, and Deno installation with its version, executable path, and whether it meets Jolt's minimum supported version, or pass `--json` for machine-readable output.
