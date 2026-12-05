---
title: Troubleshooting
description: Solutions for common problems with runtimes, packages, imports, timeouts, stale results, WebKitGTK, and local files.
---

## No JavaScript runtime found

**Cause:** Jolt bundles no JavaScript runtime. It did not find Node.js 22.12+, Bun 1.2+, or Deno 2.0+ on `PATH`, in known version manager or installer folders, or in your login shell's `PATH`.

**Fix:** Click **Install Node.js LTS** on the onboarding screen to download Node.js for Jolt only (no administrator rights and no `PATH` changes), or install Node.js, Bun, or Deno yourself and click **Scan again**. If you just installed a runtime and Jolt still says `Still none found`, open a new terminal to verify it runs, or set its full executable path in [Settings](/docs/settings/). You can also run `jolt runtimes` in a terminal to see what detection finds.

## A runtime says `too old (needs <minimum>)`

**Cause:** Jolt found an installation of Node.js, Bun, or Deno, but its version is older than the minimum supported version (Node.js 22.12, Bun 1.2, or Deno 2.0). Older versions lack features the harness requires and are never used.

**Fix:** Update the runtime to at least Node.js 22.12, Bun 1.2, or Deno 2.0, then click **Scan again** in [Settings](/docs/settings/). In project mode, if Jolt reports that the project asks for a runtime version that is not installed, install that version with your version manager and scan again.

## A package will not install

**Cause:** Package installation can fail if no npm or Bun package manager is found (for example, if only Deno is installed), if the package name is not valid (flags, paths, and URLs are rejected), if you are offline without the package in the local cache, or if the package requires an install script while `packages.runScripts` is off.

**Fix:** Check the package name (for example `zod@3` or `@scope/name`) and your network connection, then try again. Installing needs npm, which comes with Node.js, or Bun, so make sure one of them is installed. If a package needs lifecycle scripts, turn on **Let packages run install scripts** in [Settings](/docs/settings/), keeping in mind that install scripts run with your permissions.

## `<name> is not installed. Install it from the console bar or the packages panel.`

**Cause:** Your code imports a bare npm package that is not in Jolt's managed packages folder (or in the project's `node_modules` in project mode). Note two special cases:

- With automatic-runtime JSX, Jolt extracts imports before compiling JSX, so `react/jsx-runtime` is not offered for install automatically and the run shows the runtime's missing-package error.
- The `jolt` CLI does not install packages and runs from a temporary folder, so bare package imports usually fail there unless the runtime resolves them on its own.

**Fix:** Click **Install** in the console bar or add the package in the Packages panel (install `react` there for automatic JSX). You can also enable **Install missing packages automatically** in [Settings](/docs/settings/) to install missing packages after two seconds without edits.

## `Stopped: still running after <limitMs> ms.` or output flood

**Cause:** Your code had not finished after `run.timeoutMs` (5,000 ms by default), because a loop never ended or a top-level `await` waited on a promise that never settled. Or your code wrote output faster than 4 MiB per second (`Stopped: the code wrote output faster than Jolt can show it. Print less, or print less often.`).

**Fix:** Fix the loop or settle the promise, or press Stop with Cmd+. (Ctrl+. on Windows and Linux). If your code legitimately needs more time, increase **Time limit per run** in [Settings](/docs/settings/) up to 600,000 ms. If output was flooded, reduce `console.*` calls, especially inside loops or benchmark selections.

## Results look stale or greyed out

**Cause:** You are in Manual mode and edited the code since the last run (`Edited since the last run`), or the current code has a syntax error (`Syntax error, so nothing ran. The mistake is on the line marked in red or just before it.`), so the previous results remain visible as outdated (`Results from before your last edit`).

**Fix:** Press Cmd+Enter (Ctrl+Enter on Windows and Linux) to run in Manual mode, switch to Live mode with Cmd+Shift+M (Ctrl+Shift+M on Windows and Linux), or fix the syntax error marked in red.

## Deno fails with `NotCapable` (`Limited permissions`)

**Cause:** One or more Deno permission switches are turned off in [Settings](/docs/settings/). When a switch is off, Deno fails with a `NotCapable` error instead of prompting.

**Fix:** Click `Limited permissions` in the status line or open [Settings](/docs/settings/) and enable the permission your code needs.

## Linux WebKitGTK missing or outdated

**Cause:** On Linux, Jolt's window uses the system's WebKitGTK 4.1 libraries. If they are missing or outdated, the app cannot start or render correctly.

**Fix:** Install the required packages using your distribution's package manager (requires administrator rights) and keep them updated with your system updates:

```sh
# Debian, Ubuntu
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
# Fedora
sudo dnf install webkit2gtk4.1 gtk3
```

## Where settings and data live

**Settings and app data:** Open [Settings](/docs/settings/) with Cmd+, (Ctrl+, on Windows and Linux) to see the exact paths on your machine for the app data folder (holding `settings.json`, `session.json`, `env.json`, `packages/`, and any Jolt-managed `runtimes/`), the themes folder, and the snippets folder.

**Settings that are not valid:** a value in `settings.json` that is not valid is replaced by its default and named in the status line. Keys Jolt does not know are kept as they are. If `session.json` cannot be fully restored at start-up, Jolt preserves the original file as `session.unreadable.json` in the same folder. If one of these files exists but cannot be read at all (its permissions, a lock held by another program, or text that is not UTF-8), the status line says so, and Jolt does not save over that file until a restart can read it.

Environment variable values are never written to a log.
