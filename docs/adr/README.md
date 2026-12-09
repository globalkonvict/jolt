# Architecture decision records

Each significant decision has one file here in [MADR](https://adr.github.io/madr/) format. Start new ones from [0000-template.md](0000-template.md).

| ADR                                                   | Decision                                                                                      | Status   |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------- |
| [0001](0001-record-architecture-decisions.md)         | Record architecture decisions as MADR files                                                   | accepted |
| [0002](0002-run-scope-m0-through-m1.md)               | Read the goal "milestone M0-1" as M0 then M1                                                  | accepted |
| [0003](0003-transform-library-oxc.md)                 | Build `jolt-transform` on Oxc, pinned exactly                                                 | accepted |
| [0004](0004-frontend-state-management.md)             | React state plus one tiny store helper                                                        | accepted |
| [0005](0005-styling-css-modules-and-tokens.md)        | Plain CSS, CSS Modules, tokens as custom properties                                           | accepted |
| [0006](0006-component-primitives.md)                  | Native elements and WAI-ARIA patterns for UI primitives                                       | accepted |
| [0007](0007-protocol-framing.md)                      | Protocol frames on stdout with a per-process secret marker                                    | accepted |
| [0008](0008-formatter.md)                             | Embed dprint-plugin-typescript within the size budget                                         | accepted |
| [0009](0009-minimum-runtime-versions.md)              | Minimum runtimes: Node 22.12, Bun 1.2, Deno 2.0                                               | accepted |
| [0010](0010-repository-tooling.md)                    | Biome, markdownlint, cargo tools, zero-dependency scripts                                     | accepted |
| [0011](0011-cli-argument-parsing.md)                  | Parse CLI arguments by hand                                                                   | accepted |
| [0012](0012-impeccable-seed-design-md.md)             | Seed DESIGN.md with Impeccable in M0, refresh after the M2 build                              | accepted |
| [0013](0013-execution-model.md)                       | One module per runner process, with a warm spare                                              | accepted |
| [0014](0014-magic-comment.md)                         | The magic comment is a trailing `//?`                                                         | accepted |
| [0015](0015-generated-protocol-types.md)              | Generate the TypeScript protocol types from Rust with ts-rs                                   | accepted |
| [0016](0016-process-supervision.md)                   | Supervise runners with process-wrap, process groups and Job objects                           | accepted |
| [0017](0017-run-scope-m2-through-m4.md)               | Read the goal "milestone M2-4" as M2, M3 then M4                                              | accepted |
| [0018](0018-fonts-atkinson-hyperlegible.md)           | Bundle the Atkinson Hyperlegible fonts (OFL-1.1)                                              | accepted |
| [0019](0019-desktop-smoke-test.md)                    | Desktop smoke test with tauri-driver and a plain WebDriver client                             | accepted |
| [0020](0020-package-environment.md)                   | One app-managed package folder, found through each runtime's `node_modules` lookup            | accepted |
| [0021](0021-app-files-and-settings.md)                | The app's files: JSON on disk, the settings schema in TypeScript                              | accepted |
| [0022](0022-managed-nodejs.md)                        | Install Node.js for Jolt only, from nodejs.org, checked against SHASUMS256.txt                | accepted |
| [0023](0023-commands-and-menus.md)                    | One command registry gives the palette entry, the shortcut and the menu item                  | accepted |
| [0024](0024-m4-compare-viewers-permissions.md)        | Runtime compare, output viewers, fetch responses and Deno permissions                         | accepted |
| [0025](0025-m4-should-items.md)                       | The SHOULD items of M4: two built, two moved to the roadmap, VS Code themes read              | accepted |
| [0026](0026-run-scope-m5-through-m8.md)               | Read the goal "milestone M5-8" as M5, M6, M7 then M8                                          | accepted |
| [0027](0027-website-stack.md)                         | Website stack, and how the website shares the app instead of copying it                       | accepted |
| [0028](0028-measuring-the-release-build.md)           | Measure start-up, memory and typing latency inside the release app                            | accepted |
| [0029](0029-release-workflow-and-disabled-updater.md) | A tag-triggered release workflow that drafts, and an updater behind an off-by-default feature | accepted |
| [0030](0030-package-search.md)                        | Suggest packages from the npm registry's public search endpoint                               | accepted |
| [0031](0031-theme-folders-and-fonts.md)               | Themes can bring fonts, from the app or from a theme folder                                   | accepted |
| [0032](0032-integrated-terminal.md)                   | A terminal in the bottom panel, on portable-pty and xterm.js                                  | accepted |
