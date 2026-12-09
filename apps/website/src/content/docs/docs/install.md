---
title: Install
description: Supported operating systems, runtime requirements, automatic Node.js setup, and instructions for building Jolt from source.
---

## Installers

Installers for macOS, Windows, and Linux are on the [download page](/download/):

- **macOS:** the `.dmg` for your Mac (`aarch64` for Apple silicon, `x64` for Intel). Open it and drag Jolt to Applications.
- **Windows:** the `.exe` (per-user setup) or the `.msi`.
- **Linux:** the `.AppImage` (make it executable with `chmod +x`, then run it), the `.deb` for Debian and Ubuntu, or the `.rpm` for Fedora.

### Opening an unsigned build

The installers are not signed with an Apple or Microsoft certificate yet, so your system asks before opening Jolt the first time:

- **macOS:** open Jolt once; macOS says it cannot check it for malicious software. Open **System Settings**, then **Privacy & Security**, scroll down to the message about Jolt, and click **Open Anyway**. macOS asks once more, then remembers.
- **Windows:** if SmartScreen says "Windows protected your PC", click **More info**, then **Run anyway**.

## Supported systems

- **macOS:** 13 Ventura or later, on Apple silicon and Intel. Uses WKWebView, the version of the system's Safari.
- **Windows:** 10 (version 1803 or later) and 11, x64. Uses Microsoft Edge WebView2, updated by Windows; on older builds of Windows 10, the installer downloads it.
- **Linux:** Ubuntu 22.04, Debian 12, a current Fedora, or another distribution with WebKitGTK 4.1, x64. Linux requires system packages installed with administrator rights:

```sh
# Debian, Ubuntu
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
# Fedora
sudo dnf install webkit2gtk4.1 gtk3
```

## Runtimes

Jolt ships no JavaScript runtime and no browser engine. Your code runs in a runtime already installed on your computer. You need at least one:

- [Node.js](https://nodejs.org) 22.12 or newer
- [Bun](https://bun.sh) 1.2 or newer
- [Deno](https://deno.com) 2.0 or newer

Versions older than the minimum appear in the runtime list as unsupported, with the reason, and are never used.

### How Jolt finds runtimes

Jolt looks for Node.js, Bun and Deno in these places:

- A full executable path you set in [Settings](/docs/settings/). It is used before any other copy of that runtime.
- In project mode, the version the project asks for (`.nvmrc`, `.node-version`, `.tool-versions`, `package.json` `engines`, or Volta).
- Your `PATH`.
- The usual install folders of nvm, fnm, Volta, asdf, mise, n, Homebrew, nvm-windows, Scoop, Chocolatey, and the official installers.

On macOS and Linux, if a runtime is still missing, Jolt asks your login shell once with a timeout.

### When no runtime is found

If no supported runtime is found when Jolt starts, the onboarding screen offers to download the current Node.js LTS release from [nodejs.org](https://nodejs.org) for Jolt only. Jolt verifies the archive's SHA-256 checksum before unpacking it into Jolt's own folder. It needs no administrator rights and changes nothing else, not even `PATH`. You can cancel the download at any time, or remove the managed Node.js installation later in [Settings](/docs/settings/).

You can also install a runtime yourself and click **Scan again**.

## Build from source

To build Jolt from source, you need Rust (through [rustup](https://rustup.rs), using the version in `rust-toolchain.toml`), Node.js 22.12 or newer, pnpm, and [Tauri's prerequisites](https://tauri.app/start/prerequisites/) for your platform.

```sh
pnpm install   # installs the packages and the git commit-message hook
pnpm dev       # builds and opens the desktop app
pnpm verify    # runs every check; ends with VERIFY: PASS or VERIFY: FAIL
```

You can run the window in your browser against recorded runs with `pnpm dev:web`, or run a file in a terminal through the same engine:

```sh
cargo run -q -p jolt-cli -- run scratch.ts
```
