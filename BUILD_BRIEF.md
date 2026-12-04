# BUILD_BRIEF.md — Jolt (working name)

A small, fast, open-source-ready desktop playground for JavaScript and TypeScript, plus its website.

You (Claude Code) are the orchestrator and technical lead for this build. This file is the specification. A `/goal` condition points at it (Appendix A). Read all of it once before doing anything, then re-read the relevant sections at the start of each milestone.

---

## 0. How to work from this document

1. **This file is the source of truth for what to build.** `PROGRESS.md` (you create it in M0) is the source of truth for where the build stands. Your context will be compacted during a long run, so never rely on memory of earlier turns: at the start of every turn read `PROGRESS.md`, then the brief sections for the current milestone.
2. **Nobody is watching.** Do not ask questions and wait. When something is undecided, pick the option that best fits the principles in section 2, record it as an ADR (section 11), list it under "Assumptions" in `docs/HANDOFF.md`, and continue. The only reasons to stop are in section 14.
3. **Priorities are explicit.** Every feature is tagged MUST, SHOULD or COULD. MUST items gate completion. SHOULD items are done after all MUSTs; each ends up either implemented and tested or listed in `docs/ROADMAP.md` with a one-line reason. COULD items go to the roadmap unless they fall out of other work for free.
4. **Verify versions; do not trust memory.** Tauri, Oxc, Astro, the `agy` CLI, Impeccable and Ponytail all change quickly. Before using any of them, check the installed version and its current official documentation or `--help` output. Where this brief names a flag or command, treat it as "expected, confirm first". Record resolved versions in `docs/STACK.md`.
5. **Honesty rule.** Never report a check as passing unless you ran it in this session and saw it pass. Never weaken, skip, delete or mark-as-expected-failure a test, lint rule or budget to get to green. If a budget is missed, report the measured number and the cause.

---

## 1. Mission

Build **Jolt**: a desktop scratchpad where JavaScript or TypeScript runs as you type and each line's result appears beside it. It belongs to the same category as RunJS and Quokka.js, with four deliberate differences:

- **Tiny install.** The installer ships no JavaScript runtime and no browser engine. It uses the operating system's webview and the runtimes already installed on the machine.
- **Fast feedback.** Rust does the parsing, type stripping and instrumentation; a warm runtime process hides startup cost.
- **Runtime-agnostic.** Node.js, Bun and Deno are all first-class, switchable per tab.
- **Readable and extendable.** An entry-level engineer can clone the repo, understand the architecture in an afternoon, and ship a small change on day one. The project is documented to the standard of a well-run open-source project, so it can be made public later without a clean-up pass.

"Jolt" is a placeholder. Keep the product name, bundle identifier and URLs in one config module so a rename is a one-file change. In M0, check the name against npm, crates.io and GitHub, and write five alternatives to `docs/NAMING.md`. Do not block on naming.

### Clean-room rule

Build from this brief and from general knowledge of the product category. Do not download, unpack, decompile or inspect RunJS or any other proprietary tool. Do not copy their text, documentation, icons, screenshots, layout or marketing. Comparison content on the website must be factual, sourced from public pages, and free of other products' logos.

---

## 2. Principles (use these to break ties)

1. **Smallest correct solution.** Fewer dependencies, fewer abstractions, fewer lines. A plain function beats a framework.
2. **Readable by a junior.** If a newcomer would need a senior to explain a construct, rewrite it or document why it has to be that way.
3. **The user's machine is the platform.** Use what is installed. Install anything else locally, inside the app's own data directory, only with consent, and make it removable.
4. **Offline-first, private by default.** No telemetry, no accounts, no network calls except ones the user triggers (package installs, runtime download, optional AI).
5. **Results are never wrong or stale.** A late result from an old run must never render. A crash in user code must never take down the app.
6. **Extension points over plugin systems.** Make the four or five things people will want to add trivially easy to add in-repo (section 7). Do not build a plugin marketplace.
7. **Measured claims only.** Every number in the README or website comes from a script in the repo.

---

## 3. Product specification

### 3.1 Core experience — MUST

- Two-pane layout: editor on the left, results on the right, with each result vertically aligned to the line that produced it. A console panel shows `console.*` output with the originating line.
- Live mode (runs after a short debounce while typing) and manual mode (run with Ctrl/Cmd+Enter). Debounce and mode are settings.
- TypeScript and JSX work with no configuration. Top-level `await`, ESM `import` and CommonJS `require` all work.
- Per-tab runtime choice among detected runtimes, with name and version always visible. Switching runtime re-runs the tab.
- Value inspector: expandable tree for objects, arrays, Map, Set, Date, RegExp, Error (with stack mapped to original lines), Promise (settled value), typed arrays, BigInt, Symbol, functions, class instances, circular references. Large values are truncated with lazy expansion.
- Magic comments (a trailing marker on a line reports that expression's value) and logpoints (a gutter click reports a line's value without editing the code). Choose the comment syntax in an ADR; it must not collide with normal comments.
- Errors appear inline at the correct original line and in the console, with a readable message.
- Stop button, automatic timeout, and output flood protection (section 6.4).
- Multiple tabs, with the full session restored on restart.
- Command palette; every action reachable by keyboard; a shortcuts reference.

### 3.2 Packages, files and environment — MUST

- **npm packages:** an import of a missing package is detected and offered for install (or auto-installed if the user enables that). Installs are local to the app (section 5.3). A packages panel lists, adds, updates and removes them.
- **Project mode:** open a folder as the working directory; relative imports and that project's `node_modules` resolve. Jolt never modifies a project folder unless the user explicitly asks.
- **Environment variables:** global and per-tab, plus loading a `.env` file. Values are stored locally and never logged.
- **Snippets:** saved as plain files in a user-visible folder so they can be versioned with git. Search, insert, import, export.
- **Settings:** editor (font, size, tab width, line numbers, word wrap, optional Vim keymap), run behaviour, formatting, appearance, runtimes, packages, advanced. Stored as a human-readable file with a documented schema.
- **Themes:** dark, light and follow-system out of the box. A theme is one JSON file of design tokens plus syntax colours. Users can drop a theme file into a folder.
- **Formatting:** format-on-demand and optional format-on-save using an embedded Rust formatter if it fits the size budget; otherwise use a formatter found in the project or app package cache. Decide in an ADR.

### 3.3 Differentiators

- **Runtime compare — MUST.** Run the same tab on two or three runtimes side by side and show differing results clearly.
- **Hard isolation — MUST.** User code always runs in a separate process that can be killed. For Deno, expose its permission flags as toggles.
- **Rich viewers — MUST:** table view for arrays of objects, JSON tree, and an HTTP response viewer (status, headers, body) for `fetch` results. Full support for `console.table`, `console.group`, `console.time`, `console.count`, `console.assert`.
- **CLI — MUST.** `jolt run <file>` prints instrumented results in the terminal using the same core crates. This is also the main integration-test surface.
- **Benchmark mode — SHOULD.** Compare two or more selections with warm-up and report ops/sec with variance, labelled clearly as a micro-benchmark.
- **Value history — SHOULD.** For a line executed many times, scrub through the recorded values.
- **Type checking — SHOULD.** Real diagnostics using a `typescript` package installed into the app's package cache and run as a language-service worker in the user's runtime, with an editable `tsconfig`. Type stripping in Rust stays the execution path either way.
- **Browser pane — SHOULD.** A sandboxed frame in the system webview for DOM, canvas and CSS experiments. Document the engine differences between platforms.
- **VS Code theme import — SHOULD.**
- **AI assistant — COULD.** Behind a small provider interface; bring-your-own key or a local model endpoint; off by default; keys in the OS keychain.

### 3.4 Budgets

Gating (enforced by `pnpm verify --full`):

- Installer for the host platform: target 15 MB or less, hard limit 25 MB.
- Transform (parse, strip types, instrument) of the 200-line reference snippet: p95 of 5 ms or less in the benchmark suite.
- Frontend JavaScript shipped in the app: 1.5 MB or less uncompressed for the initial load; heavy viewers are lazy-loaded.

Reported, not gating (measured by `scripts/measure` and written to `docs/PERFORMANCE.md`): cold start to interactive, idle memory, and keystroke-to-result latency with a warm runner.

---

## 4. Architecture

### 4.1 Stack

- **Shell:** Tauri 2 (current stable). The Rust side of the app is a thin layer of commands over the core crates.
- **Core:** Rust workspace. Start with three crates and split further only with an ADR:
  - `jolt-transform` — parsing, type stripping, instrumentation, import extraction, source maps. Built on Oxc (preferred) or SWC; decide in an ADR based on binary size and API stability.
  - `jolt-core` — runtime detection and management, process supervision, the run protocol, package installs, persistence (settings, tabs, snippets). One module per concern.
  - `jolt-cli` — the `jolt` command-line binary.
- **Frontend:** React and TypeScript with Vite. CodeMirror 6 for the editor (not Monaco, for size). State management, styling approach and component primitives are your choice; record each as an ADR judged on bundle size, simplicity and newcomer familiarity.
- **Harness:** a zero-dependency JavaScript file that runs inside the user's runtime, receives instrumented code, and reports values. It must behave identically on Node, Bun and Deno on all three operating systems.
- **Contract types:** IPC and protocol types are defined once in Rust and generated for TypeScript (for example with `ts-rs` or `tauri-specta`). No hand-maintained duplicates.
- **Website:** Astro with Starlight for documentation (section 12).

### 4.2 Repository layout

```
apps/desktop/          Tauri app: src/ (React), src-tauri/ (thin Rust shell)
apps/website/          Astro + Starlight site
crates/jolt-transform/
crates/jolt-core/
crates/jolt-cli/
packages/harness/      JS that runs inside the user's runtime
packages/protocol/     generated TS types (do not edit by hand)
docs/                  architecture, ADRs, contributor guides, AI working files
scripts/               verify, measure, release helpers
```

Use pnpm workspaces and a Cargo workspace. One command installs everything (`pnpm install`), one runs the app (`pnpm dev`), one checks everything (`pnpm verify`).

### 4.3 Browser-preview mode — MUST

The frontend talks to the backend only through one typed IPC module. Provide a second implementation of that module backed by recorded fixtures, so `pnpm dev:web` runs the whole UI in an ordinary browser. This is what makes design iteration, Playwright tests and screenshots possible without a desktop session.

### 4.4 Security model

- User code runs with the user's own privileges in a child process, exactly as if they had run it in a terminal. State this plainly in `SECURITY.md` and in first-run copy.
- The main webview loads only bundled content, under a strict Content Security Policy. Tauri capabilities are the minimum required, listed and justified in `docs/architecture/security.md`.
- Downloads come only from official sources over HTTPS and are checksum-verified (section 5.2).
- Package installs default to not running lifecycle scripts; enabling them is an explicit setting with a warning.
- No `unsafe` Rust without an ADR.

---

## 5. Runtimes and dependencies (nothing bundled)

### 5.1 Detecting installed runtimes

Find Node.js, Bun and Deno in this order: a path pinned in settings; in project mode, the version the project asks for (`.nvmrc`, `.node-version`, `.tool-versions`, `package.json` engines or Volta field) resolved through the matching version manager; `PATH`; then known install locations for nvm, fnm, Volta, asdf, mise, n, Homebrew, nvm-windows, Scoop, Chocolatey and the official installers.

Desktop apps on macOS and Linux often start with a different `PATH` from the user's shell. Handle this: probe known locations first, then ask the login shell once, with a timeout, and cache the answer.

Validate every candidate by running its version command with a timeout. Store name, version, path and how it was found. Define minimum supported versions in an ADR; show older ones as unsupported with the reason. Re-scan on demand and on app start.

Each runtime is one adapter implementing one small trait (detect, build run command, build install command, capabilities). Adding a fourth runtime must be a one-file change plus a registry line.

### 5.2 When no runtime is installed

Show an onboarding screen with three choices: install Node.js LTS for Jolt only; open instructions for installing Node, Bun or Deno yourself; scan again.

"Install for Jolt only" downloads the official archive for the host platform into the app data directory, verifies its SHA-256 against the publisher's checksum file, needs no administrator rights, and never edits `PATH` or shell profiles. It requires an explicit click, shows progress, can be cancelled, and can be removed from Settings. Managed runtimes appear in the runtime list labelled as managed.

### 5.3 Local package installs

- `jolt-transform` extracts bare import specifiers, ignoring runtime built-ins.
- Missing packages install into an app-managed environment under the app data directory, using a package manager already on the machine (prefer the one that matches the active runtime; fall back to whatever is found, including the npm that ships with a managed Node). Never install globally. Never touch a project's `package.json` or lockfile in project mode unless the user asks.
- Work offline from the local cache when possible, and fail with an actionable message when not.
- Decide in an ADR how Deno resolves packages (its own npm specifiers versus the shared environment).

---

## 6. Execution engine

### 6.1 Flow

Editor change → debounce → transform in Rust → send to a runner process → harness executes → events stream back → UI renders by line.

Every run has an ID. Starting a new run cancels the previous one for that tab. The UI drops any event whose run ID is not current.

### 6.2 Instrumentation

Top-level expression statements, magic-comment lines and logpoints report their value with the original line and column. `console.*` calls are attributed to their line. Loop bodies that report values record every iteration up to a cap (this feeds value history). Source maps keep error positions pointing at the user's original code.

### 6.3 Protocol

Newline-delimited JSON events (run started, value, console, error, finished, plus package and diagnostics messages). User writes to stdout and stderr must never corrupt the protocol; choose the framing in an ADR and prove it with tests that print protocol-looking text from user code. Version the protocol and document it in `docs/reference/protocol.md` with examples.

Value serialization happens in the harness: depth-limited, cycle-safe, size-capped, with handles for lazy expansion.

### 6.4 Process supervision

Keep one warm, idle runner per tab so a run does not pay runtime startup. Kill and replace it on stop, timeout, crash or runtime switch. Enforce a configurable wall-clock timeout and an output rate limit. A runaway `while (true)` must leave the app fully responsive and recover in well under a second after the timeout fires. Clean up child processes on tab close and app exit on all three operating systems (no orphans; test this).

---

## 7. Extensibility

There are five extension points. Each has a registry, one worked example in the codebase, and a how-to guide of no more than one page:

1. **Runtime adapter** (Rust trait).
2. **Output viewer** (React component registered against a value kind).
3. **Theme** (JSON token file).
4. **Setting** (one schema entry generates the storage, the default and the settings UI row).
5. **Command** (one registration gives a palette entry, an optional shortcut and a menu item).

**Newcomer test — MUST.** For each of the five guides, start a fresh subagent on the smallest available model in a scratch worktree, give it only the guide and the repository, and ask it to add a trivial new instance (for example a "solarized" theme or a "duration" viewer). The guide passes when the subagent finishes without extra hints and `pnpm verify` is green. If it fails, fix the guide or the code, not the test. Discard the scratch work; log results in `docs/ai/NEWCOMER_TESTS.md`.

---

## 8. Design

The design has to be good enough that a developer screenshots it. Use the Impeccable skill.

1. In M0, check whether Impeccable is installed in this project. If not, install it the way its current documentation says (expected: `npx impeccable install`), then confirm its command list.
2. Run its setup command (expected: `/impeccable init`) so it writes `PRODUCT.md` and `DESIGN.md`. It will ask discovery questions. Answer them yourself from Appendix C instead of waiting for a human.
3. Before building each major surface (main window, onboarding, settings, packages panel, website landing page), run the planning step (expected: `/impeccable shape`). After building, run critique and audit, fix what they find, then polish.
4. If Impeccable cannot be installed, fall back to the `frontend-design` skill if present, otherwise to Appendix C, and note this in `docs/HANDOFF.md`.

Fixed requirements regardless of tooling:

- Design tokens as CSS custom properties; themes are token sets; no hard-coded colours in components.
- Dark and light themes both meet WCAG 2.2 AA contrast. Full keyboard operation, visible focus, screen-reader labels, and reduced-motion support.
- Fonts and icons are bundled, open-licensed and subset. The app makes no network request for assets.
- Motion is brief and functional. Results appearing beside code must feel instant and must not shift layout.
- Review real screenshots (Playwright against `pnpm dev:web`, both themes, three window sizes) during critique. Save final ones to `docs/screenshots/` for the README and website.

UI design work stays in the main Claude session; do not hand it to `agy` (section 13.3).

---

## 9. Code quality

### 9.1 Ponytail

Ponytail is installed. Confirm its commands (expected: `/ponytail lite|full|ultra|off`, plus review and audit skills). Use `full` for implementation. Run its review on every milestone diff before merging and act on the findings.

One boundary: the documentation, tests, accessibility and error handling required by this brief are requirements, not over-engineering. If a minimalism rule conflicts with a MUST here, this brief wins.

### 9.2 Readability rules

- Every source file starts with a short header: what this module does, why it exists, what it talks to.
- Soft limits: functions around 50 lines, files around 300 lines. Exceed them only with a comment explaining why.
- Rust: no custom macros beyond derives; avoid lifetime and generic gymnastics in public APIs; errors via typed enums with messages that tell the user what to do next; `#![deny(missing_docs)]` on every crate; clippy with warnings as errors.
- TypeScript: `strict` on; no `any` without a justifying comment; TSDoc on every export; components do one thing.
- Comments explain why, not what. No commented-out code. No TODO without a linked roadmap entry.
- UI strings live in one module so translation is possible later. Do not add an i18n framework now.

### 9.3 Dependencies

Before adding one, ask whether the standard library, the platform or an existing dependency already does the job. Only licences compatible with MIT distribution (MIT, Apache-2.0, BSD, ISC, and MPL-2.0 with a note). Enforce with `cargo deny` and an npm licence check. Generate `THIRD_PARTY_NOTICES.md`. Workers may propose dependencies; only the orchestrator adds them.

### 9.4 Git

Local commits only. Conventional Commits, small and focused, enforced by a commit lint. `main` is always green. One branch and one worktree per task. Never push, never create remotes, never rewrite `main` history.

---

## 10. Testing and verification

- **Rust:** unit tests per module; property tests for the transform where cheap; integration tests that run real code on every runtime found on the machine. A missing runtime produces a visible SKIPPED row, never a silent pass. Node must be present (system or managed) for the gate.
- **Harness:** the same conformance suite runs against Node, Bun and Deno.
- **Frontend:** Vitest and Testing Library for logic and components; Playwright against browser-preview mode for the main flows; automated accessibility checks in those flows.
- **Desktop smoke test:** where the host supports WebDriver for Tauri, launch the built app, run a snippet and assert on the result. Otherwise record SKIPPED with the reason.
- **Coverage:** 80% line coverage on `jolt-transform` and `jolt-core`, 70% on frontend logic. Report it in the verify table.
- **Benchmarks:** Criterion benchmarks for the transform; `scripts/measure` for installer size, bundle size, start-up and latency.

`pnpm verify` runs format, lint, type-check, unit, integration, web end-to-end, docs checks (links, missing docs, Markdown lint, API reference build) and licence checks. `pnpm verify --full` adds the host-platform release build, budgets, the website build and Lighthouse. Both end by printing a table with one row per check (PASS, FAIL or SKIPPED with reason) and a final line `VERIFY: PASS` or `VERIFY: FAIL`, and exit non-zero on any FAIL.

Continuous integration: a GitHub Actions workflow that runs `pnpm verify` on Linux, macOS and Windows, and a release workflow that builds installers for all three. You cannot run them; lint them and document them.

---

## 11. Documentation standard

Everything below is MUST. The test is whether a stranger could use, build, change and release the project from the docs alone.

**Repository root:** `README.md` (what it is, screenshot, install, quick start, feature list, measured numbers, how it works in five sentences, links); `CONTRIBUTING.md`; `CODE_OF_CONDUCT.md` (current Contributor Covenant); `SECURITY.md`; `LICENSE` (MIT, see section 14); `CHANGELOG.md` (Keep a Changelog format, Semantic Versioning); `THIRD_PARTY_NOTICES.md`; `AGENTS.md` as the single rules file for AI coding agents, with `CLAUDE.md` importing it and a pointer file for whatever `agy` reads; `.editorconfig`; issue and pull-request templates.

**`docs/`, organised by Diátaxis:**

- *Tutorials:* "Your first change in 30 minutes" (clone, run, change a label, add a test, verify).
- *How-to guides:* the five extension guides from section 7; debugging the app; adding a setting end to end; cutting a release; updating dependencies.
- *Reference:* protocol, settings schema, theme tokens, CLI, IPC commands, keyboard shortcuts; generated rustdoc and TypeDoc.
- *Explanation:* `ARCHITECTURE.md` with Mermaid diagrams (components, one run's lifecycle, process model); security model; why no bundled runtime; platform webview differences; glossary.
- *Decisions:* `docs/adr/NNNN-title.md` in MADR format for every significant choice, including each one this brief delegated to you.
- *Project:* `ROADMAP.md`, `STACK.md`, `PERFORMANCE.md`, `SUPPORT_MATRIX.md` (OS versions, webview requirements, runtime versions), `HANDOFF.md`, `NAMING.md`.

The user-facing documentation (install, features, settings, troubleshooting, FAQ) lives in the website's docs section and is the single copy; the README links to it.

Write for a reader with one year of experience: define terms on first use, show the command and its expected output, and say what to do when it fails.

---

## 12. Website

Astro with Starlight in `apps/website`.

**Pages:** landing; features; download (per-platform buttons pointing at a releases URL held in one config value, clearly marked "coming soon" until a release exists); user documentation; contributor documentation; changelog (rendered from `CHANGELOG.md`); roadmap; an honest "how Jolt compares" page.

**Rules:**

- Landing page designed with Impeccable to the same standard as the app, sharing its tokens. It shows the real product: actual screenshots from `docs/screenshots/` and, if feasible within budget, a short interactive demo built from the real frontend in browser-preview mode.
- No invented testimonials, user counts, logos or benchmark numbers. Every figure is produced by `scripts/measure` and labelled with machine and date.
- Performance and quality: Lighthouse 95 or higher in all four categories on landing and one docs page; no layout shift; works without JavaScript for content; WCAG 2.2 AA.
- SEO basics: titles, descriptions, canonical URLs, Open Graph images, sitemap, `robots.txt`, `llms.txt`.
- Deployment: include configuration and a guide for Cloudflare Pages. Do not deploy.

---

## 13. Working method: orchestration, parallelism and model routing

### 13.1 Roles

- **Orchestrator (this session):** architecture, contracts, ADRs, task cards, UI design with Impeccable, integration, merging, gates. Only the orchestrator merges to `main`.
- **Claude subagents:** implementation and review tasks, each with an explicitly chosen model.
- **`agy` headless workers:** self-contained, low-risk, easily verified tasks, and independent cross-model review.

### 13.2 Task cards

Every delegated task gets `docs/ai/tasks/T-NNN.md` (template in Appendix B) containing the goal, the exact files it may touch, the contracts it must honour, the acceptance commands, and what is out of scope. A worker receives its task card, `AGENTS.md`, and nothing else by default. A task that cannot be specified this tightly is not ready to delegate.

Parallel rules: one git worktree and branch per task; no two running tasks may touch the same file; at most three Claude subagents and three `agy` processes at once; contracts (types, traits, protocol) are written and merged by the orchestrator before any tasks that depend on them start.

Worker output is untrusted until checked. For every returned task: read the diff, run the acceptance commands yourself, run `pnpm verify`, then merge or send back with specific feedback. Two failed attempts mean you reroute the task up one tier.

### 13.3 Routing table

Use the cheapest worker that can do the task reliably. Set the model explicitly on every spawn; never let a mechanical task inherit the top model.

| Kind of work | Worker | Model tier |
|---|---|---|
| Architecture, crate and IPC contracts, ADRs, milestone planning, final integration | Orchestrator | Strongest Claude model |
| Transform and instrumentation, process supervision, protocol framing, runtime download and checksum code, Tauri capabilities | Orchestrator or Claude subagent | Strongest Claude model |
| Hard debugging across module boundaries | Orchestrator or Claude subagent | Strongest Claude model |
| Feature implementation against a merged contract (stores, panels, settings UI, viewers, CLI subcommands, runtime adapters) | Claude subagent | Mid-tier Claude model |
| UI design, critique and polish | Orchestrator with Impeccable | Strongest Claude model; not delegated |
| Mechanical edits: scaffolding, renames, config files, lint fixes, fixture files, changelog entries | Claude subagent or `agy` | Smallest Claude model, or fastest Gemini model at low effort |
| Test-case expansion for pure functions with an existing example test | `agy` | Fast Gemini model, medium effort |
| First drafts of reference docs and how-to guides from code that is already merged | `agy` | Fast Gemini model, medium effort |
| Website content pages, FAQ, theme JSON files | `agy` | Fast Gemini model, medium effort |
| Whole-repo consistency read (do docs match code? dead links? naming drift?) | `agy`, read-only | Strongest Gemini model, high effort |
| Independent review of a finished milestone diff | `agy`, read-only, plus one fresh Claude subagent | Strongest Gemini model, high effort; mid-tier Claude |
| Newcomer tests (section 7) | Claude subagent | Smallest Claude model, by design |

Use `agy` for Gemini-family models only. Claude-model work goes through Claude Code's own subagents, so the two subscriptions' quotas complement each other.

### 13.4 Using `agy`

1. **Preflight (M0).** Run `agy --version` and `agy --help`. Run `agy models` and write the slugs to `docs/ai/MODELS.md`, mapped to the tiers "fast" and "strongest". Never guess a slug; an unknown one fails the run.
2. **Smoke test.** Run a trivial headless prompt with output redirected to a file and a 60-second timeout. Some versions have hung with redirected output. If it hangs, errors or reports missing authentication, mark the `agy` lane disabled in `docs/ai/DELEGATION_LOG.md`, route its rows to Claude subagents, and carry on. Authentication is a human step; do not attempt it.
3. **Invocation.** From inside the task's worktree, as a background shell command (confirm flag names first):
   `agy -p "<task card text>" --model <slug> --effort <low|medium|high> --output-format json --print-timeout 20m > .ai-logs/T-NNN.json 2> .ai-logs/T-NNN.err`
4. **Permissions.** Give the least that lets the task finish: pre-approved tool rules or an accept-edits mode, with the sandbox flag on. Review tasks run in a read-only or plan mode. Use the skip-all-permissions flag only inside a disposable worktree for a task that needs no network and no package installs.
5. **Reading results.** Exit code 0 does not mean success: tools that were denied are skipped silently. Check the JSON status field and the actual diff.
6. **Failure.** Retry once. On a second failure, quota exhaustion or timeout, reroute to a Claude subagent and log it.
7. **Never give `agy`:** secrets or environment files, anything outside the repository, merges, history rewriting, dependency additions, security-sensitive code, or UI design.

### 13.5 Logs

`docs/ai/DELEGATION_LOG.md` gets one line per delegated task: ID, worker, model, effort, outcome (merged first time, merged after rework, rerouted), and a short note. Summarise it in the final report so the owner can see where each tool earned its keep. `.ai-logs/` is git-ignored.

---

## 14. Human-only steps and blockers

Do not attempt these. Prepare everything up to them and describe each in `docs/HANDOFF.md` with exact steps:

- Final product name and domain. Final licence choice (MIT is used as the default so the repo is open-source-ready; it stays private until the owner decides).
- Creating a remote, pushing, publishing packages, deploying the website.
- Code signing and notarisation certificates; updater signing keys. Scaffold the updater but leave it disabled.
- Authenticating `agy` or any other account.
- Anything needing administrator rights (for example system webview libraries on Linux). If one is missing, give the exact command for the owner to run.

A **blocker** is something from this list that prevents all remaining work. Before declaring one, finish and verify everything that does not depend on it. Then commit `BLOCKERS.md` and print a report that starts with `BLOCKED:`, names the blocker, and shows the command and error that prove it.

---

## 15. Milestones and gates

Finish each milestone before starting the next, except where tasks are explicitly parallel. A milestone is done when its gate report has been printed in the conversation: the milestone's checklist, the `pnpm verify` table, and the commit hash. Then tick it in `PROGRESS.md`.

**M0 — Foundations.** Toolchain preflight (Rust, Node, pnpm, Tauri prerequisites for the host OS, Playwright browsers, `agy`, Impeccable, Ponytail), with results in `docs/STACK.md`. Workspace scaffold. `pnpm verify` skeleton with the summary table. CI workflow files. `AGENTS.md`, `PROGRESS.md`, ADR template and the first ADRs (transform library, state management, styling, protocol framing, formatter, minimum runtime versions). Naming check. Impeccable setup producing `PRODUCT.md` and `DESIGN.md`. `agy` preflight and smoke test.

**M1 — Engine without UI.** `jolt-transform`, the harness, runtime detection, the protocol, process supervision and `jolt run` in the CLI. Conformance suite green on every runtime present. Transform benchmark within budget. Runaway-loop and orphan-process tests green.

**M2 — App shell and live loop.** Tauri app with editor, aligned results, console, inspector, errors, live and manual modes, stop and timeout, runtime picker. Browser-preview mode. First Impeccable shape, critique and audit cycle on the main window.

**M3 — Everyday features.** Tabs and session restore, packages, project mode, environment variables, snippets, settings, themes, formatting, command palette, shortcuts, onboarding including the managed-runtime install.

**M4 — Differentiators.** Runtime compare, rich viewers, full console API, Deno permission toggles. Then SHOULD items in the order listed in section 3.3, each implemented or moved to the roadmap with a reason.

**M5 — Design and accessibility pass.** Full Impeccable critique, audit and polish across every surface in both themes. Accessibility checks green. Final screenshots captured.

**M6 — Documentation.** Everything in section 11 complete. All five newcomer tests pass. Docs checks green. `agy` whole-repo consistency read done and its findings resolved.

**M7 — Website.** Section 12 complete; Lighthouse thresholds met; deployment guide written.

**M8 — Release readiness and audit.** Host-platform release build; `scripts/measure` run and `docs/PERFORMANCE.md` written; budgets met; release workflow and guide written. Independent review of the whole repository by a fresh Claude subagent and by `agy`, findings fixed or recorded. `pnpm verify --full` green on a clean checkout. `HANDOFF.md` and the final report written.

---

## 16. Final report

Print this in the conversation at the end, and save it as `docs/FINAL_REPORT.md`:

1. Milestone checklist with commit hashes.
2. The complete `pnpm verify --full` table from the final run.
3. Measured numbers: installer size, frontend bundle size, transform p95, cold start, idle memory, keystroke-to-result latency, with machine details.
4. Feature matrix: every MUST, SHOULD and COULD item marked done or deferred, with a reason for each deferral.
5. Newcomer-test results for the five guides.
6. Delegation summary: tasks per worker and model, first-time merge rate, reroutes.
7. Assumptions made and ADR index.
8. Human-only steps remaining, in order.
9. Known issues and risks, stated plainly.

---

## Appendix A — `/goal` commands

A goal condition is limited to 4,000 characters and is judged only from what appears in the conversation, which is why the gates above require printed reports. Run in auto mode so tool calls do not wait for approval.

**Whole build (single line):**

```
/goal Build the project specified in BUILD_BRIEF.md at the repository root, milestone by milestone, obeying every rule in it. At the start of each turn read PROGRESS.md and the brief sections for the current milestone before acting. This goal is met only when ONE of the following has been shown in this conversation. (A) DONE: all four hold — (1) you have printed PROGRESS.md and every milestone M0 to M8 is ticked with a commit hash; (2) the most recent run of `pnpm verify --full`, executed after the final commit, is shown with its complete summary table, every row PASS or SKIPPED-with-reason, the line `VERIFY: PASS`, and exit code 0; (3) you have printed the Final Report defined in section 16 of the brief with all nine parts filled from real measurements and real test runs; (4) `git status` is shown clean on main. (B) BLOCKED: you have printed a report whose first line starts with `BLOCKED:` naming a blocker that only a human can clear under section 14 of the brief, showing the exact command and error that prove it, confirming that all work not dependent on it is finished and passing `pnpm verify`, and BLOCKERS.md is committed. Constraints that must hold throughout: never weaken, skip, delete or stub a test, lint rule, budget or feature to reach green; never claim a check passed without showing its output from this session; never push, publish, deploy, create a remote, or run anything requiring administrator rights; do not wait for human input — decide, record an ADR, and continue; delegate only as section 13 of the brief allows, setting the model explicitly for every subagent and agy run.
```

**One milestone at a time (more reliable for a build this size; replace N):**

```
/goal Complete milestone MN of BUILD_BRIEF.md at the repository root, obeying every rule in it, and do not start later milestones. At the start of each turn read PROGRESS.md and the brief sections for MN. Met only when this conversation shows EITHER (A) the MN gate report: the MN checklist from section 15 with every item done, the full summary table from a `pnpm verify` run executed after the last MN commit ending in `VERIFY: PASS` with exit code 0, the commit hash, PROGRESS.md printed with MN ticked, and `git status` clean; OR (B) a report whose first line starts with `BLOCKED:` naming a human-only blocker under section 14 with the command and error that prove it, and BLOCKERS.md committed. Never weaken, skip or stub a check or feature to reach green; never claim a pass without showing output from this session; never push, publish or deploy; do not wait for human input — decide, record an ADR, continue; delegate only as section 13 allows with the model set explicitly on every subagent and agy run.
```

To cap a run, append a clause such as `or stop after 150 turns and print a status report`.

---

## Appendix B — Task card template

```markdown
# T-NNN: <imperative title>

Worker: <claude-subagent | agy>   Model: <slug>   Effort: <low|medium|high>
Branch / worktree: task/T-NNN

## Goal
<One paragraph: what exists when this is done and why it matters.>

## You may change
<Exact paths or globs. Anything else is off limits.>

## Contracts to honour
<Types, traits, protocol messages, design tokens — with file paths. Do not alter them.>

## Acceptance
<Commands to run and what passing looks like. Always ends with `pnpm verify`.>

## Out of scope
<Things that look related but must not be done here. No new dependencies; propose them in your summary instead.>

## Report back
<Summary of changes, commands run with results, open questions, proposed follow-ups.>
```

---

## Appendix C — Design brief (answers for Impeccable's discovery questions)

- **Who it is for:** working JavaScript and TypeScript developers and learners who want to try an idea in seconds without creating a project. They live in editors and terminals and judge tools by speed and restraint.
- **Jobs:** test a snippet; explore a library's API; reproduce a bug; transform some data; compare how runtimes behave; teach or learn a language feature.
- **Feeling:** instant, calm, precise. A well-made instrument, not a dashboard. The code and its results are the interface; chrome recedes.
- **Signature element:** the alignment of each result with its line of code. Typography, spacing and motion all serve that relationship.
- **Tone of voice:** plain, brief, technical where needed, never cute. Error messages say what happened and what to do.
- **Density:** high information density with generous line height in the editor; panels collapse; nothing modal unless it must be.
- **Themes:** dark and light are equals, designed together.
- **Avoid:** generic AI-product gradients and glows, glass effects, oversized rounded cards, emoji as icons, marketing illustration, anything that imitates another playground's look, decorative animation, and settings screens that look like forms from an admin template.
- **Website:** same identity as the app. The first screen shows the product working. Content over spectacle; fast above all.
- **Constraints:** bundled open-licensed fonts and icons; WCAG 2.2 AA; reduced motion respected; must look right on WebKit and Chromium-based webviews.
