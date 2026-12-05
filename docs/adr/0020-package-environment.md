---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0020: One app-managed package folder, found through each runtime's own `node_modules` lookup

## Context and Problem Statement

A run's module lives in Jolt's private run folder, not next to the user's code (ADR 0013). In M1, a bare import such as `import _ from 'lodash'` therefore fails on every runtime. BUILD_BRIEF section 5.3 asks for:

- missing packages to install into an app-managed environment with a package manager already on the machine, never globally;
- project mode to resolve the project's own `node_modules`, without Jolt ever writing into the project;
- an ADR on how Deno resolves packages.

How does a run find packages, and where do they go?

## Decision Drivers

- The same import must work on Node.js, Bun and Deno.
- Jolt never writes into a project folder (section 3.2), and never installs globally.
- Smallest correct solution: no resolver of our own, no loader hooks per runtime.
- Lifecycle scripts stay off unless the user turns them on (section 4.4).

## Considered Options

- Put the run folder inside the package folder, and link the project's `node_modules` into it.
- Rewrite bare specifiers to absolute paths in the transform, resolving packages in Rust.
- Resolution hooks in the harness (`module.register` on Node.js, `Bun.plugin`, an import map on Deno).

## Decision Outcome

Chosen option: the run folder lives inside the package folder. Every runtime then finds packages the way it does for any file, by walking up the parent folders to a `node_modules`. This was checked on 2026-12-04 with Node.js 26.9, Bun 1.4.2 and Deno 2.9.8: a module two folders below the package folder imported a package from there, and a package from a linked project folder. A copy outside the folder failed to import either, as a control.

- **Layout.** `<app data>/packages/` holds a `package.json` and `node_modules`. Run folders are `<app data>/packages/.runs/jolt-<pid>-<nonce>/`.
- **Project mode.** Modules go into a `project-<hash>/` subfolder of the run folder, one per project folder so two projects in one session never share it (Amended 2026-12-05 after the M6 consistency read: first written as `project/`), which holds a `node_modules` link to the project's `node_modules`. The link is a symlink on macOS and Linux and a directory junction on Windows (made with `mklink /J`, which needs no administrator rights). The walk up finds the project's packages first, then the app's. The link sits in Jolt's folder, so the project is never written.
- **Deno.** Deno uses the same folder. A `package.json` with `node_modules` next to it puts Deno in its "bring your own node_modules" mode, so one install serves all three runtimes. `npm:` and `jsr:` specifiers keep working through Deno's own cache.
- **Package manager.** Each runtime adapter builds the install, update and remove commands:
  - Node.js and Deno use the `npm` next to the Node.js executable (on Deno, if a Node.js is found);
  - Bun uses `bun`.

  Commands always target the package folder:
  - npm runs with `--prefix <folder> --ignore-scripts --no-audit --no-fund --prefer-offline`;
  - Bun runs with `--cwd <folder>` and leaves lifecycle scripts off (`--ignore-scripts`).

  The "run install scripts" setting removes `--ignore-scripts`, with a warning.
- **Missing packages.** After the transform, every bare package name it reports (built-ins excluded) is checked:
  - for a folder `node_modules/<name>` in the package folder;
  - in project mode, also in `<project>/node_modules`.

  Names found in neither come back with the run start, so the app can offer an install. Auto-install is a setting.
- **Offline.** `--prefer-offline` uses the package manager's cache first. When an install fails, the manager's own message is shown with what to do next.

### Consequences

- Good, because there is no resolver to maintain: each runtime's own rules (`exports`, conditions, CommonJS) apply unchanged.
- Good, because one installed package works on all three runtimes.
- Bad, because a project whose packages sit in a parent folder's `node_modules` (some monorepos) resolves only its own folder's. A shortcut, recorded in `docs/ROADMAP.md`.
- Bad, because Windows junctions are created by starting `cmd`. They are tested only in CI, since the development machine is macOS.

### Confirmation

`crates/jolt-core/tests/packages.rs`:

- installs a local package fixture with each package manager present;
- imports it on every runtime present;
- imports a linked project package, checking it wins over an app-installed one of the same name;
- checks that missing names are reported.
