# Why Jolt bundles no runtime

Jolt ships no JavaScript runtime and no browser engine. Your code runs in the Node.js, Bun or Deno already on your computer, and the window is drawn by the operating system's own webview. This page explains why, and what that costs.

## What it buys

- **A tiny install.** A Node.js binary alone is tens of megabytes; a browser engine is more. Without them, the installer targets 15 MB or less (BUILD_BRIEF section 2; measured numbers are in [PERFORMANCE.md](../PERFORMANCE.md)).
- **Your code runs where it will really run.** The scratchpad uses the same runtime and version as your project and your server, so a result in Jolt is a result you can trust. In a project folder, Jolt picks the version the project asks for (`.nvmrc`, `.node-version`, `.tool-versions`, `package.json` `engines` or Volta).
- **Every runtime is first-class.** Node.js, Bun and Deno are each one adapter (`crates/jolt-core/src/runtimes/`). You can switch per tab, or run one file on all three and compare the results (ADR 0024).
- **No stale copy to patch.** A bundled runtime would need a Jolt release for every security fix in it. Your installed runtime is updated the way you already update it.
- **Nothing is installed behind your back.** Jolt never changes your `PATH`, shell profile or global packages.

## What it costs, and how Jolt pays

| Cost                                                                                                                   | How Jolt handles it                                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finding the runtime is harder. Apps started from the Dock or a launcher often get a shorter `PATH` than your terminal. | Detection checks a pinned path, the project's version, `PATH`, the usual install folders of nvm, fnm, Volta, asdf, mise, n, Homebrew, Scoop and others, then asks your login shell once, with a timeout (`runtimes/detect.rs`).          |
| Some machines have no runtime at all.                                                                                  | The onboarding screen offers to download Node.js LTS for Jolt only, from nodejs.org, checked against its published SHA-256, with no administrator rights and no `PATH` change. It can be removed from Settings (ADR 0022).               |
| Old versions lack what the harness needs.                                                                              | Minimum versions are fixed (Node.js 22.12, Bun 1.2, Deno 2.0, ADR 0009). Older ones are listed as unsupported, with the reason, and never used.                                                                                          |
| The three runtimes behave differently.                                                                                 | The harness uses only what all three share, and the conformance tests run the same snippets on each (`pnpm verify` rows `test: conformance (...)`). Where results differ, that is often what you want to know, so compare mode shows it. |
| Packages must come from somewhere.                                                                                     | Missing packages install into a folder of Jolt's own, with the npm or Bun already on the machine, never globally and never into your project unless you ask (ADR 0020).                                                                  |

## Options we did not take

- **Bundle Node.js.** Simple, but it makes the installer several times larger, pins everyone to one version and one runtime, and makes Jolt responsible for that runtime's security updates.
- **Embed a small engine** such as QuickJS. Small, but not Node-compatible: no `node:` modules and no npm packages, so most real code would not run.
- **Run code in the webview.** Nothing to install, but no `node:` modules, a different engine on each operating system, and an endless loop would freeze the window. Jolt keeps your code out of the window entirely: it runs in a separate process that Jolt can always stop (ADR 0013, ADR 0016).

## Read next

- [Architecture](ARCHITECTURE.md): how a run works.
- [Support matrix](../SUPPORT_MATRIX.md): which versions are supported.
- [Add a runtime adapter](../how-to/add-a-runtime-adapter.md): a fourth runtime is one file and one registry line.
