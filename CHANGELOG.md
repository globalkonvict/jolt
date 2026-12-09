# Changelog

All notable changes to Jolt are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Jolt uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html). [How to cut a release](docs/how-to/cut-a-release.md) explains how an entry moves from Unreleased to a version.

## [Unreleased]

### Added

- A terminal in the bottom panel, beside Console, Inspector and Packages: `` Ctrl+` `` opens it and takes you back to the code. It runs your login shell or one you choose, starts in the tab's project folder, and keeps running while hidden. Its settings are under Settings, Terminal.
- Completions as you type: names from your code, keywords, snippets and the JavaScript globals that Node.js, Bun and Deno share. "Suggest completions" in Settings turns them off.
- A line that runs in a loop lists every value or print it produced: open it from the arrow beside its result, or with the Right arrow key in the results column. The code below moves down to make room, so other results stay on their lines.
- The packages panel suggests packages from the npm registry as you type a name. Searching sends what you type to `registry.npmjs.org`, and only then (ADR 0030).
- Four dark themes: Afterglow, Synth Dusk, Ultraviolet and Night City, three of them with a neon glow behind the code.
- Themes can choose a code and interface font, build on any built-in theme with `extends`, and ship font files in a theme folder (ADR 0031).
- JetBrains Mono is bundled for its ligatures, with a "Font ligatures" setting, and Nerd Font icons show in every code font.
- Retrowave, a dark synthwave theme in hot pink, electric cyan and sunset yellow, where each token glows in its own colour. A theme asks for that with `"glow": "currentColor"`.
- A "Glow brightness" setting (Settings, Appearance) dims the glow of every neon theme, down to 0 for no glow at all, and the palette has Toggle glow, Brighter glow and Dimmer glow. The glow is off when the system asks for more contrast.
- The command palette has a **Commands** button in the status line, finds a command when you type its shortcut (`cmd s`, `⌘S`, `ctrl+shift+p`, `f9`), and shows every shortcut a command has. Its new "Change theme…" command previews each theme as you move through the list.
- The terminal panel's backend: the desktop app finds the installed shells and runs the one you pick in a pseudo-terminal.

### Changed

- Console output from a loop is counted (`×3`) like values, instead of showing only the last print.
- Settings opens in a tab of its own at the end of the tab strip. Opening it again shows that tab instead of adding another, and Cmd/Ctrl+W on Settings closes it, not the code tab under it.

## [0.1.0] - 2026-12-05

The first release. The installers are not signed yet; the [install guide](https://jolt.sarthakwarlock.workers.dev/docs/install/#opening-an-unsigned-build) says how to open them.

### Added

- Code runs as you type, and each line's result appears beside it, in JavaScript or TypeScript (JSX and TSX too).
- Your own Node.js 22.12+, Bun 1.2+ or Deno 2.0+ runs the code, chosen per tab. Jolt finds runtimes installed with nvm, fnm, Volta, asdf, mise, n, Homebrew, Scoop, Chocolatey or the official installers.
- Without a runtime, Jolt can download Node.js LTS for itself only, checked against its published SHA-256, with no administrator rights.
- Live mode, which runs after a pause in typing, and manual mode, which runs on Cmd or Ctrl+Enter. Stop and a time limit for runaway code.
- Errors appear at the line that threw them, with the stack mapped back to your code.
- A console panel with the line each message came from, including `console.table`, groups, `time`, `count` and `assert`.
- An inspector for any result: an expandable tree, a table, a JSON tree, an HTTP response view, and a scrubber through the values a line produced.
- `//?` at the end of a line reports that line's value anywhere, and logpoints do the same without editing the code.
- Compare mode runs one tab on two or three runtimes and marks the lines whose results differ.
- Benchmark mode times two or more selections against each other.
- Deno permission switches, shown as "Limited permissions" in the status line.
- Tabs, with the whole session restored on restart.
- Project mode: open a folder, and its relative imports, `node_modules` and runtime version apply.
- Missing packages are detected and installed into a folder of Jolt's own, never into your project.
- Environment variables, for all tabs, per tab, or from a `.env` file.
- Snippets: save, search, insert, import and export.
- Formatting on demand and on save, with dprint built in or the project's own formatter.
- A command palette, keyboard shortcuts and a native menu for every command.
- A settings page backed by a hand-editable `settings.json`.
- Dark and light themes that can follow the system, plus your own themes and VS Code colour themes.
- The `jolt` command line: `jolt run file.ts` prints each line's result, and `jolt runtimes` lists what was found.
- Installers for macOS (Apple silicon and Intel), Windows (`.msi` and `.exe`) and Linux (`.AppImage`, `.deb` and `.rpm`).
- A website with the user guide, contributor guides, this changelog, the roadmap, a comparison with other tools, and a demo of the real window that runs in the page.
