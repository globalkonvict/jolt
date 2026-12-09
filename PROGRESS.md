# Progress

Where the build stands. `BUILD_BRIEF.md` says what to build; this file says how far it has got. Read it at the start of every turn.

## Current state

- **Run scope:** this run covers milestones M5, M6, M7 and M8, in order (ADR 0026). Earlier runs: M0 and M1 (ADR 0002), M2 to M4 (ADR 0017).
- **Active milestone:** none. M8, release readiness and audit, is merged to `main`.
- **Next action:** review and merge branch `feat/editor-themes-search` (post-0.1.0 features, below). What is left of the 0.1.0 build is the owner's (`docs/HANDOFF.md`), summarised in `docs/FINAL_REPORT.md`.

## Milestones

| Milestone                          | Status | Gate commit |
| ---------------------------------- | ------ | ----------- |
| M0 — Foundations                   | done   | `831cf12`   |
| M1 — Engine without UI             | done   | `0aeff2a`   |
| M2 — App shell and live loop       | done   | `1c26a69`   |
| M3 — Everyday features             | done   | `4cb9ed7`   |
| M4 — Differentiators               | done   | `6714aee`   |
| M5 — Design and accessibility pass | done   | `5a3ac9f`   |
| M6 — Documentation                 | done   | `484666f`   |
| M7 — Website                       | done   | `a42bec7`   |
| M8 — Release readiness and audit   | done   | `73f98b0`   |

## After 0.1.0: requested features (branch `feat/editor-themes-search`)

- [x] Completions as you type, with an on/off setting (`editor.autocomplete`)
- [x] Line history: every value or print of a loop line, listed under it; the editor makes room so results stay on their lines (e2e test in Chromium and WebKit)
- [x] Package search from the npm registry's public endpoint, no key (ADR 0030)
- [x] Extendable themes: fonts, `extends`, theme folders with font files, a `glow` token (ADR 0031)
- [x] Four neon dark themes, JetBrains Mono with ligatures (setting `editor.ligatures`), Nerd Font symbols
- [x] Settings opens in a tab of its own; opening it again goes to that tab, and Mod-W there closes Settings, not the code tab
- [x] Command palette: a Commands button in the status line, search by shortcut, every shortcut shown, and a "Change theme…" picker with live preview
- [x] Retrowave, a synthwave theme where each token glows in its own colour (`"glow": "currentColor"`), and a "Glow brightness" setting (`appearance.glow`, 0 is no glow) with Toggle, Brighter and Dimmer glow commands
- [x] Terminal tab in the bottom panel: detected shells, seven `terminal.*` settings, Ctrl+` to open and close (ADR 0032; portable-pty and xterm.js)
- [ ] Owner: try the terminal in the desktop app on Windows and Linux (ADR 0032 follow-ups in `docs/ROADMAP.md`)
- [ ] Owner: confirm the CC BY 4.0 icon sets in the bundled Nerd Font (ADR 0031)
- [ ] Recapture `docs/screenshots/` (`pnpm screenshots`) and an Impeccable critique of the new surfaces

## M0 checklist (BUILD_BRIEF section 15)

- [x] Toolchain preflight (Rust, Node, pnpm, Tauri prerequisites, Playwright browsers, `agy`, Impeccable, Ponytail) recorded in `docs/STACK.md`
- [x] Workspace scaffold (Cargo and pnpm workspaces, three crates, `product.json`)
- [x] `pnpm verify` skeleton with the summary table
- [x] CI workflow files (`.github/workflows/ci.yml`, T-001)
- [x] `AGENTS.md` (with `CLAUDE.md` import and `GEMINI.md` pointer)
- [x] `PROGRESS.md`
- [x] ADR template and first ADRs: transform library (0003), state management (0004), styling (0005), protocol framing (0007), formatter (0008), minimum runtime versions (0009); also 0001, 0002, 0006, 0010, 0011
- [x] Naming check (`docs/NAMING.md`)
- [x] Impeccable setup producing `PRODUCT.md` and `DESIGN.md` (seed; ADR 0012)
- [x] `agy` preflight and smoke test (`docs/ai/MODELS.md`)
- [x] Ponytail review of the M0 diff, findings acted on (4 findings, all fixed with tests)
- [x] Gate: `pnpm verify` PASS after the last M0 commit, merged to `main` (last M0 work commit `831cf12`)

## M1 checklist (BUILD_BRIEF section 15)

- [x] Contracts first: protocol types with generated TypeScript (`packages/protocol`, ADR 0015) and the runtime adapter trait
- [x] `jolt-transform`: parse, strip types, instrument, imports, source maps (T-004, Claude subagent)
- [x] Harness: one zero-dependency module on Node.js, Bun and Deno, nonce-framed events (ADR 0007, ADR 0013)
- [x] Runtime detection: PATH, version managers, known folders, login shell (T-003, Claude subagent)
- [x] Protocol reference (`docs/reference/protocol.md`)
- [x] Process supervision: process groups and Job objects, timeout, flood limit, warm spare, parent-death watchdog (ADR 0016)
- [x] `jolt run` and `jolt runtimes` in the CLI (`docs/reference/cli.md`)
- [x] Conformance suite green on every runtime present: Node.js 26.9.0, Bun 1.4.2, Deno 2.9.8 (one `pnpm verify` row each)
- [x] Transform benchmark within budget: p95 about 0.12 ms against 5 ms (`full: budgets` row)
- [x] Runaway-loop and orphan-process tests green (`crates/jolt-core/tests/supervision.rs`, `crates/jolt-cli/tests/cli.rs`)
- [x] Ponytail review of the M1 diff, findings acted on (4 findings plus a closed-pipe panic, all fixed with tests)
- [x] Gate: `pnpm verify` PASS after the last M1 commit, merged to `main` (last M1 work commit `0aeff2a`)

## M2 checklist (BUILD_BRIEF section 15)

- [x] Run scope recorded (ADR 0017)
- [x] Impeccable shape brief for the main window
- [x] App session engine in `jolt-core`: per-tab warm runners, run IDs, stop, timeout, expand
- [x] IPC contract types generated for TypeScript
- [x] Tauri app: thin commands over the core crates, minimum capabilities, strict CSP
- [x] Editor (CodeMirror 6) with results aligned to their lines and change bars
- [x] Console panel with originating lines
- [x] Value inspector (expandable tree, lazy expansion)
- [x] Errors inline at the original line and in the console
- [x] Live and manual modes (debounce, Ctrl/Cmd+Enter)
- [x] Stop button and timeout
- [x] Runtime picker with name and version; switching re-runs
- [x] Browser-preview mode (`pnpm dev:web`) backed by recorded fixtures
- [x] Frontend tests (Vitest), web end-to-end tests (Playwright) with accessibility checks, wired into `pnpm verify`
- [x] Impeccable critique and audit of the main window, findings fixed
  - Critique: 24/40, P0 to P2 all fixed (T-005, T-006).
  - Audit: 16/20, all fixed except text scaling, which is deferred to the M3 editor font setting.
  - Then polish, and `DESIGN.md` plus `.impeccable/design.json` recorded from the build.
- [x] Ponytail review of the M2 diff, findings acted on
  - 3 findings: 2 fixed with tests.
  - 1 recorded as a shortcut in ADR 0016 and the ROADMAP.
  - The Impeccable passes also found and fixed a real-path stack-mapping bug in `jolt-core`.
- [x] Gate: `pnpm verify` PASS after the last M2 commit, merged to `main` (last M2 work commit `1c26a69`)

## M3 checklist (BUILD_BRIEF section 15)

- [x] Contracts: package folder (ADR 0020), app files and settings (ADR 0021), managed Node.js (ADR 0022), commands (ADR 0023), environment variables in `RunSpec`
- [x] App files: atomic `load_file` and `save_file`, user themes, snippets folder
- [x] Settings registry, settings page and generated reference (Impeccable shape first)
- [x] Themes: dark, light, follow-system, user theme folder
- [x] Tabs with the full session restored on restart
- [x] Command registry: palette, shortcuts, native menu, shortcuts reference
- [x] Packages: missing-import detection, install, packages panel (T-007; Impeccable shape first)
- [x] Project mode: open a folder; relative imports and its `node_modules` resolve; the version it asks for (section 5.1)
- [x] Environment variables: global, per tab, `.env` file
- [x] Snippets: save, search, insert, import, export
- [x] Formatting: embedded dprint, project tool when configured, format on demand and on save (T-009, ADR 0008 size rule)
- [x] Onboarding with the managed Node.js install (T-008; Impeccable shape first)
- [x] Impeccable critique and audit of onboarding, settings and the packages panel, findings fixed
  - Critique: 24/40 (dual assessment, T-011 and T-012); found a P0 crash (new tab with the console open), fixed in the shared `useStore`.
  - Audit: 16/20; all P0 to P2 fixed. Four P3s go to the M5 design pass (ROADMAP), as does a test of the native menu.
  - Then polish; `DESIGN.md`, `.impeccable/design.json` and the shape brief record the as-built decisions (page-title step, unnumbered onboarding).
- [x] Ponytail review of the M3 diff, findings acted on
  - 13 findings (T-013), all fixed with tests, except two Windows-only fixes (junction quoting, removal while running). Those have no test on this machine (macOS); they compile and run only in CI's Windows job.
- [x] Gate: `pnpm verify` PASS after the last M3 commit, merged to `main` (last M3 work commit `4cb9ed7`)

## M4 checklist (BUILD_BRIEF section 15)

- [x] Contracts first (ADR 0024): `Permissions` and `Grant` for the runtime adapter, `Preview::Response` and `ResponseBody` (protocol version 2), the viewer registry, compare keys, and the M4 shape brief
- [x] Runtime compare: two or three runtimes side by side, with differing lines marked and counted
- [x] Hard isolation with Deno's permission flags as toggles, and a "Limited permissions" status item
- [x] Rich viewers: table, JSON tree, HTTP response (T-014)
- [x] Full console API: `table` and groups in the panel; `time`, `count` and `assert` from M1
- [x] SHOULD items in order (ADR 0025):
  - benchmark mode: built;
  - value history: built (scrubber);
  - type checking: moved to the roadmap;
  - browser pane: moved to the roadmap;
  - VS Code theme import: built (T-015).
- [x] Impeccable critique and audit of the M4 surfaces, findings fixed:
  - critique 28/40 (T-016, T-017); every P1 and P2 finding fixed;
  - audit: compare colours added to the contrast test, a tab panel for the viewer tabs, a racy alignment e2e fixed;
  - screenshots in both schemes at 1440×900, 1200×760 and 800×600.
- [x] Ponytail review of the M4 diff (T-018): 9 findings, all fixed with tests that fail without the fix
- [x] Gate: `pnpm verify` PASS after the last M4 commit, merged to `main` (last M4 work commit `6714aee`)

## M5 checklist (BUILD_BRIEF section 15)

- [x] Run scope recorded (ADR 0026)
- [x] Full Impeccable critique across every surface in both themes (dual-agent, T-019 and T-020)
  - 29/40, up from 24; 37 findings (1 P1, 8 P2, 28 P3); 126 detector page scans, one real finding.
- [x] Impeccable audit across every surface: 16/20; its P2 (no page zoom) fixed with Tauri's zoom keys and one permission
- [x] Findings fixed, including the items the M3 and M4 briefs left for M5
  - All 37, among them benchmark selections from the keyboard (the M4 leftover) and the four M3 P3s. The M3 native-menu test is now a unit test; driving the real menu stays on the roadmap with the desktop smoke test.
- [x] Polish, and `DESIGN.md` plus the surface brief updated from the build
- [x] Accessibility checks green (axe in every e2e flow, contrast test, keyboard walk-through)
  - axe in both schemes on every surface; ground/ink and ground/ink-muted added to the contrast test; e2e tests for keyboard benchmark selections, focus after Remove, Escape from the panel, new-tab focus, the Tab hint and the tab overflow markers.
- [x] Final screenshots captured in `docs/screenshots/` (both themes, three window sizes): 26 pictures, recaptured by `pnpm screenshots`
- [x] Ponytail review of the M5 diff, findings acted on
  - 9 findings (T-021), all fixed; five with tests that fail without the fix.
- [x] Gate: `pnpm verify` PASS after the last M5 commit, merged to `main` (last M5 work commit `5a3ac9f`)

## M6 checklist (BUILD_BRIEF section 15)

- [x] Everything in section 11:
  - root files: README rewritten (screenshot, install, quick start, features, measured numbers, how it works in five sentences, links), CONTRIBUTING, CODE_OF_CONDUCT (Contributor Covenant 3.0), SECURITY, LICENSE, CHANGELOG, THIRD_PARTY_NOTICES (generated and checked), AGENTS/CLAUDE/GEMINI, `.editorconfig`, issue and PR templates;
  - tutorial: `docs/tutorials/first-change.md`, rehearsed in a scratch worktree;
  - how-to: the five extension guides, debugging, a setting end to end, cutting a release, updating dependencies;
  - reference: protocol, settings, theme tokens (now generated), CLI, IPC, shortcuts, CI; rustdoc and TypeDoc built by `pnpm verify`;
  - explanation: ARCHITECTURE.md with three Mermaid diagrams, security model, why no bundled runtime, webview differences, glossary;
  - project: ROADMAP, STACK, PERFORMANCE (gating numbers; M8 adds `scripts/measure`), SUPPORT_MATRIX, HANDOFF, NAMING; `docs/README.md` indexes it all.
- [x] All five newcomer tests pass (T-025 to T-029, haiku, no hints, `pnpm verify` PASS in each worktree; `docs/ai/NEWCOMER_TESTS.md`), guides fixed from their findings
- [x] Docs checks green (markdown lint, links, rustdoc, TypeDoc, Biome format of Markdown)
- [x] `agy` whole-repo consistency read (T-030) done and its findings resolved
  - Read-only (`--mode plan`), strongest model at high effort; 28 findings, all checked: 27 true and fixed, 1 partly (`docs/ai/CONSISTENCY_READ.md`).
- [x] Gate: `pnpm verify` PASS after the last M6 commit, merged to `main` (last M6 work commit `484666f`)

## M7 checklist (BUILD_BRIEF section 15)

- [x] Section 12 complete: Astro 7 and Starlight 0.43 in `apps/website` (ADR 0027)
  - pages: landing, features, download (one card per platform, linking to `releasesUrl`, "coming soon" until `CHANGELOG.md` has a version), the user guide, contributor docs and changelog and roadmap synced from the repository at build time, and an honest compare page (sources read 2026-12-05);
  - the landing page shares the app's tokens and fonts, shows real screenshots and results recorded from the real engine through the app's own code, and opens the real frontend in browser-preview mode in place of Figure 1. No testimonials, counts, logos or benchmark numbers; measured figures wait for `scripts/measure` (M8);
  - SEO: titles, descriptions, canonical URLs, Open Graph images, sitemap, `robots.txt`, `llms.txt`.
- [x] Landing page designed with Impeccable: direction contract, first-viewport checks at 390 and 1440, detector clean (8 type-size advisories, judged right for the page), finish review T-033 (fix with 8 material fixes, all applied, then ship), and `DESIGN.md` updated (T-034)
- [x] Lighthouse thresholds met, in `pnpm verify --full` (`full: lighthouse`): landing 100/100/100/100 and the docs page 99/100/100/100 (plus Agentic Browsing 100 on both), with layout shift exactly 0, now enforced. `font-display: optional` with preloaded faces removed a 0.035 shift from the title's font swap.
- [x] Works without JavaScript and meets WCAG 2.2 AA, in `pnpm verify --full` (`full: website e2e (axe, no JS, demo)`, 28 tests): axe on 12 kinds of page in both schemes, content with JavaScript off, and the demo on wide and narrow screens under the real CSP. It found two faults Lighthouse missed, both fixed: Starlight's search button name (WCAG 2.5.3) and code blocks that scrolled but could not be focused (WCAG 2.1.1).
- [x] Deployment guide written (`docs/how-to/deploy-website.md`) with Cloudflare Pages config (`wrangler.jsonc`, `public/_headers`); nothing deployed
- [x] Checks extended to the website: links in website content resolve against its pages, and the hard-coded colour check scans `apps/website/src`
- [x] Gate: `pnpm verify --full` PASS after the last M7 work commit (`a42bec7`, 34 passed, 1 skipped with its reason), merged to `main`

## M8 checklist (BUILD_BRIEF section 15)

- [x] Host-platform release build: `pnpm --filter desktop build:release` on macOS (arm64), and in `pnpm verify --full` (`full: host release build`)
- [x] `scripts/measure` run and `docs/PERFORMANCE.md` written: measurement mode in the release app (ADR 0028). The latest run is from `4086ba2`, the code after the review fixes: cold start 357 ms, first result 480 ms, idle memory 305 MB, keystroke to result 349 ms (300 ms of it live mode's pause). The numbers are in `docs/measurements.json`, the README and the landing page's Table 2, labelled with machine and date
- [x] Budgets met (`full: budgets`): installer 7.4 MB of 15, start-up JavaScript 0.78 MB of 1.5, transform p95 0.127 ms of 5
- [x] Release workflow and guide written: `.github/workflows/release.yml` builds four targets on a `v*` tag and creates a draft release only; `docs/how-to/cut-a-release.md` and `docs/reference/ci.md` describe it (ADR 0029). The updater is scaffolded behind the off-by-default `updater` feature, and `full: updater scaffold compiles` lints it
- [x] Independent review of the whole repository by a fresh Claude subagent (T-035, `sonnet`) and by `agy` (T-036, `gemini-4-hydrogen-high`, plan mode): 23 distinct findings, 18 fixed, 1 hardened, 1 partly agreed, 3 recorded on the roadmap (`docs/ai/REVIEW_M8.md`)
- [x] `pnpm verify --full` green on a clean checkout: a fresh worktree of `ec6f4fe`, frozen-lockfile install, 36 checks: 35 passed, 0 failed, 1 skipped (desktop smoke, ADR 0019), `VERIFY: PASS`, exit code 0. The table is in `docs/FINAL_REPORT.md`
- [x] `HANDOFF.md` (every human-only step in order, with commands) and the final report (`docs/FINAL_REPORT.md`) written
- [x] Gate: `pnpm verify --full` PASS on `main` after the merge (printed in the gate report)

## Decisions and assumptions

ADR index: `docs/adr/README.md`. Assumptions for the owner: `docs/HANDOFF.md`.
