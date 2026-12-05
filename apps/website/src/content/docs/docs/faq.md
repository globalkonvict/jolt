---
title: FAQ
description: Answers to common questions about Jolt, supported systems and runtimes, TypeScript, JSX, privacy, and local files.
---

## Does Jolt bundle Node.js?

No. Jolt ships no JavaScript runtime and no browser engine, which keeps the installer small. It runs your code in the Node.js, Bun, or Deno already on your computer. If none is installed, the onboarding screen offers to download Node.js LTS from `https://nodejs.org` for Jolt only, verified by SHA-256 checksum, with no administrator rights and no `PATH` changes.

## Does it send data anywhere?

No. Jolt has no accounts, collects no telemetry, and makes no network requests of its own. Network requests happen only when your code makes them, when you install packages, or when you choose to download managed Node.js. Environment variables stay on your computer and are never logged.

## Which operating systems does it support?

Jolt supports macOS 13 Ventura or later (Apple silicon and Intel), Windows 10 (version 1803 or later) and Windows 11 (x64), and Linux distributions with WebKitGTK 4.1 such as Ubuntu 22.04, Debian 12, or a current Fedora (x64).

## Which runtimes does it support?

Jolt supports Node.js 22.12 or newer, Bun 1.2 or newer, and Deno 2.0 or newer. It finds runtimes on `PATH`, in common version managers and installers (nvm, fnm, Volta, asdf, mise, n, Homebrew, nvm-windows, Scoop, Chocolatey, and official installers), and in your login shell on macOS and Linux.

## Can it use my project's `node_modules`?

Yes, in project mode. Open a folder with Cmd+O (Ctrl+O on Windows and Linux) and Jolt uses it as the working directory so relative imports and that project's `node_modules` resolve, without modifying your `package.json` or lockfile. Walking up to a parent folder's `node_modules` in a monorepo is not built yet and is listed on the [roadmap](/roadmap/).

## Does Jolt do TypeScript type checking?

No, not yet. Jolt strips TypeScript types in Rust so TypeScript runs immediately with no configuration, but full TypeScript type checking is deferred on the [roadmap](/roadmap/) as a separate milestone.

## Does it support JSX?

Yes. JSX and TSX work with no configuration. Because Jolt lists imports before compiling JSX, an automatic-runtime import such as `react/jsx-runtime` is not offered for install automatically; if you need it, install `react` from the Packages panel.

## Does it support browser APIs?

No. Your code always runs in Node.js, Bun, or Deno in a separate process—never in the app's webview—so `node:` modules and runtime APIs work while browser DOM, canvas, and CSS APIs are not available. A sandboxed browser pane for DOM, canvas, and CSS experiments is deferred on the [roadmap](/roadmap/).

## Is Jolt free?

Yes. Jolt is open-source software released under the MIT licence.

## How is it different from a REPL?

Instead of evaluating one line at a time in a stateful session, Jolt re-runs your scratchpad in a fresh process after each edit and displays every line's result aligned beside the code, with tree, table, JSON, and HTTP response viewers. It also includes TypeScript and JSX without configuration, `//?` magic comments, F9 logpoints, side-by-side runtime comparison, micro-benchmarking, local npm package management, and project mode. See [How Jolt compares](/compare/).

## Where are my files kept?

Settings (`settings.json`), open tabs (`session.json`), environment variables (`env.json`), installed packages (`packages/`), and any Jolt-managed Node.js (`runtimes/`) live in Jolt's app data folder. User themes live in the themes folder, and snippets are saved as plain files in your snippets folder (which you can change in [Settings](/docs/settings/)). Open Settings with Cmd+, (Ctrl+, on Windows and Linux) to see the exact paths on your computer.
