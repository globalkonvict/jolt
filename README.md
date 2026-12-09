# Jolt

A small, fast desktop scratchpad for JavaScript and TypeScript. Code runs as you type, and each line's result appears beside it, in the Node.js, Bun or Deno you already have. "Jolt" is a working name.

**Website:** <https://jolt.sarthakwarlock.workers.dev>, with the user guide, a demo of the real window that runs in the page, and the changelog.

![Jolt: code on the left, each line's result on the right](docs/screenshots/hero-dark@2x.png)

> **Status:** 0.1.0, the first release. [Download it](https://github.com/globalkonvict/jolt/releases/latest) for macOS, Windows or Linux. The installers are not signed yet, so your system asks once before opening Jolt ([how to open it](https://jolt.sarthakwarlock.workers.dev/docs/install/#opening-an-unsigned-build)).

## Install

The full user guide (install, features, settings, troubleshooting and a FAQ) is on the [website](https://jolt.sarthakwarlock.workers.dev/docs/), written in [`apps/website/src/content/docs`](apps/website/src/content/docs/docs/index.md).

Installers are on the [releases page](https://github.com/globalkonvict/jolt/releases). You also need one JavaScript runtime: [Node.js](https://nodejs.org) 22.12 or newer, [Bun](https://bun.sh) 1.2 or newer, or [Deno](https://deno.com) 2.0 or newer. If none is installed, Jolt offers to download Node.js for itself only, with no administrator rights. Supported systems: macOS 13+, Windows 10 and 11, and Linux with WebKitGTK 4.1 ([support matrix](docs/SUPPORT_MATRIX.md)).

## Quick start

1. Open Jolt. The first tab already holds a short example, with its results beside it.
2. Type. After a short pause, every line shows its value. Errors appear at the line that threw them.
3. Click a result to open it in the inspector: a tree, a table, a JSON view or an HTTP response.
4. End a line with `//?` to see its value inside a function or a loop.
5. Press Cmd+Shift+P (Ctrl+Shift+P on Windows and Linux) for every command.

## Features

- **Results beside your code,** in JavaScript, TypeScript, JSX and TSX, with no build step.
- **Your own runtime,** chosen per tab: Node.js, Bun or Deno, found wherever nvm, fnm, Volta, asdf, mise, Homebrew or Scoop put them.
- **Compare runtimes:** run one tab on two or three runtimes and see the lines that differ.
- **Benchmark** two selections against each other.
- **A console** with the line each message came from, including `console.table` and groups.
- **Every pass of a loop:** open a line's history to list each value or print it produced.
- **npm packages:** search the registry as you type; missing imports are detected and installed into a folder of Jolt's own, never into your project.
- **Project mode:** open a folder, and its relative imports, `node_modules` and runtime version apply.
- **Environment variables,** per tab or from a `.env` file, and Deno permission switches.
- **Safe to experiment:** a time limit stops runaway loops, and everything your code started is stopped with it.
- **Completions as you type,** snippets, formatting, a command palette that also finds commands by their shortcut, and a native menu.
- **Themes:** dark, light, five neon dark themes (with a glow you can dim or turn off), your own (with their own fonts), or VS Code themes. Ligatures and Nerd Font icons included.
- **Private:** no account, no telemetry, and no network use except what you ask for.
- **The `jolt` command** runs a file through the same engine in a terminal.

## Numbers

Measured on 2026-12-05 on an Apple M4 (16 GB, macOS 27.0.1) from the release build, by `node scripts/measure.mjs` ([PERFORMANCE.md](docs/PERFORMANCE.md) has the details). `pnpm verify --full` fails if a budget is missed; the last three numbers are reported, not gated.

| What                                              | Measured                                          | Budget |
| ------------------------------------------------- | ------------------------------------------------- | ------ |
| Installer (macOS `.dmg`)                          | 7.4 MB                                            | 15 MB  |
| JavaScript loaded at start-up                     | 0.78 MB                                           | 1.5 MB |
| Transform of a 200-line file, 95th percentile     | 0.13 ms                                           | 5 ms   |
| Launch to a window you can type in                | 357 ms                                            | none   |
| Keystroke to result                               | 349 ms, of which 300 ms is the pause after typing | none   |
| Memory at idle: app, webview, two Node.js runners | 305 MB                                            | none   |

## How it works

You type JavaScript or TypeScript in the window. After a short pause, Rust parses your code and rewrites it so that each line reports its own value. That rewritten module runs in a fresh process of the Node.js, Bun or Deno already on your computer. A small script that Jolt loads into that process, the harness, sends each result back as a structured message. The window shows each result beside the line that produced it, and drops anything that belongs to an older run.

The window is the operating system's own webview, driven by [Tauri](https://tauri.app). [ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) has the diagrams.

## Build from source

You need Rust (through [rustup](https://rustup.rs)), Node.js 22.12 or newer, pnpm, and [Tauri's prerequisites](https://tauri.app/start/prerequisites/) for your system.

```sh
pnpm install   # installs the packages and the git commit-message hook
pnpm dev       # builds and opens the desktop app
pnpm verify    # runs every check; ends with VERIFY: PASS or VERIFY: FAIL
```

`pnpm dev:web` runs the window in your browser instead, replaying recorded runs. Without the window, the `jolt` command runs a file through the same engine:

```sh
cargo run -q -p jolt-cli -- run scratch.ts
```

## Contributing

Start with [Your first change in 30 minutes](docs/tutorials/first-change.md), then [CONTRIBUTING.md](CONTRIBUTING.md). Jolt is built to be extended: there is a one-page guide each for adding a runtime, an output viewer, a theme, a setting and a command. Everything else is indexed in [docs/README.md](docs/README.md).

- [CHANGELOG.md](CHANGELOG.md): what changed.
- [docs/ROADMAP.md](docs/ROADMAP.md): what is planned.
- [SECURITY.md](SECURITY.md): how to report a vulnerability.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): how we treat each other.

## Licence

[MIT](LICENSE). Jolt includes open-source software listed, with its licences, in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
