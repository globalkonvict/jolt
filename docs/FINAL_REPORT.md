# Final report

The build of Jolt from `BUILD_BRIEF.md`, milestones M0 to M8, ended on 2026-12-05. This is the report section 16 asks for. Everything here can be checked in the repository: `PROGRESS.md` has each milestone's checklist, `docs/adr/` the decisions, `docs/ai/DELEGATION_LOG.md` the delegated work, and `docs/HANDOFF.md` what is left for the owner.

## 1. Milestones

Each milestone was finished, gated with `pnpm verify` (`--full` from M7), merged to `main` and ticked in `PROGRESS.md` before the next one began. The gate commit is the last work commit on the milestone's branch.

| Milestone                          | Gate commit | What it delivered                                                                                                                                          |
| ---------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0 — Foundations                   | `831cf12`   | Toolchain preflight, workspace, `pnpm verify` with its table, CI, ADRs 0001 to 0012, the naming check, `PRODUCT.md` and `DESIGN.md`, `agy` preflight       |
| M1 — Engine without UI             | `0aeff2a`   | `jolt-transform`, the harness, runtime detection, the protocol, process supervision, `jolt run`; conformance on Node.js, Bun and Deno                      |
| M2 — App shell and live loop       | `1c26a69`   | The Tauri app: editor, aligned results, console, inspector, errors, live and manual modes, stop and timeout, browser preview                               |
| M3 — Everyday features             | `4cb9ed7`   | Tabs and session restore, packages, project mode, environment variables, snippets, settings, themes, formatting, palette, onboarding                       |
| M4 — Differentiators               | `6714aee`   | Runtime compare, rich viewers, the full console API, Deno permissions, benchmark mode, value history, VS Code themes                                       |
| M5 — Design and accessibility pass | `5a3ac9f`   | Impeccable critique, audit and polish of every surface in both themes; accessibility checks; final screenshots                                             |
| M6 — Documentation                 | `484666f`   | Section 11's documents, five newcomer tests passed, docs checks, the `agy` consistency read with every finding resolved                                    |
| M7 — Website                       | `a42bec7`   | The Astro and Starlight site, Lighthouse 100/100/100/100 on the landing page, WCAG 2.2 AA end-to-end tests, the deployment guide                           |
| M8 — Release readiness and audit   | `73f98b0`   | Release build, `scripts/measure` and `docs/PERFORMANCE.md`, the release workflow, the disabled updater, two independent reviews, `HANDOFF.md`, this report |

## 2. `pnpm verify --full`, final run

This run was on a clean checkout: a fresh `git worktree` of `ec6f4fe`, the last code and measurement commit of M8, with `pnpm install --frozen-lockfile --offline` and no files from the working copy. Exit code 0. The gate run on `main` after the merge is printed in the M8 gate report.

```text
Check                                      Result   Time    Detail
-----------------------------------------  -------  ------  ----------------------------------------
format: rust                               PASS     0.3s
format: js/ts/json                         PASS     1.5s    Checked 372 files in 32ms. No fixes applied.
lint: rust (clippy)                        PASS     26.4s       Finished `dev` profile [unoptimized + debuginfo] target(s) in 26.3
lint: js/ts (biome)                        PASS     0.2s    Checked 374 files in 70ms. No fixes applied.
lint: commit messages                      PASS     0.1s    commit lint: 188 commit message(s) OK
lint: no hard-coded colours                PASS     0.1s    colours: 119 files use theme tokens only
lint: CI workflows                         PASS     0.1s
typecheck: scripts                         PASS     0.6s    $ tsc -p tsconfig.json
typecheck: packages                        PASS     4.6s    apps/website typecheck: Done
test: rust unit                            PASS     40.7s        Running unittests src/lib.rs (target/llvm-cov-target/debug/build/
test: rust integration                     PASS     16.4s        Running tests/instrumentation.rs (target/llvm-cov-target/debug/bu
test: conformance (node)                   PASS     43.9s   node: conformance suites passed
test: conformance (bun)                    PASS     3.4s    bun: conformance suites passed
test: conformance (deno)                   PASS     3.5s    deno: conformance suites passed
contracts: product name synced             PASS     0.1s    tauri.conf.json matches product.json
contracts: generated types up to date      PASS     0.2s    generated files up to date: packages/protocol/src
contracts: third-party notices up to date  PASS     0.7s    THIRD_PARTY_NOTICES.md is up to date
test: scripts                              PASS     0.3s    $ node --test scripts/test/
test: js unit                              PASS     10.1s   apps/desktop test: Done
coverage: desktop frontend >= 70%          PASS     0.1s    coverage: 84.9% of 2374 lines (2015 covered), floor 70%
test: web e2e                              PASS     69.8s   [WebServer] $ vite
test: desktop smoke                        SKIPPED  -       macOS has no tauri-driver; the embedded driver needs prerelease crates (ADR 0019)
coverage: jolt-transform >= 80%            PASS     1.0s    coverage: jolt-transform 97.9% of 654 lines (640 covered), floor 80%
coverage: jolt-core >= 80%                 PASS     0.4s    coverage: jolt-core 93.3% of 3555 lines (3317 covered), floor 80%
docs: markdown lint                        PASS     1.1s    Summary: 0 issues in 0 files
docs: links                                PASS     0.1s    links: 127 Markdown files, no broken relative links
docs: rustdoc (missing docs = error)       PASS     3.0s       Generated /Users/vinayak/development/jolt/.worktrees/m8-clean/targe
docs: typedoc                              PASS     4.1s    $ typedoc --options typedoc.json
licences: rust (cargo deny)                PASS     0.9s    bans ok, licenses ok, sources ok
licences: npm                              PASS     0.3s    licences: 544 npm package versions OK (26 shipped)
full: host release build                   PASS     183.2s          /Users/vinayak/development/jolt/.worktrees/m8-clean/target/rel
full: updater scaffold compiles            PASS     22.1s       Finished `dev` profile [unoptimized + debuginfo] target(s) in 21.8
full: budgets                              PASS     47.9s   budgets: every budget is met
full: website build                        PASS     3.6s    [39m
full: website e2e (axe, no JS, demo)       PASS     8.6s    $ playwright test
full: lighthouse                           PASS     21.4s   $ node scripts/lighthouse.mjs
-----------------------------------------  -------  ------  ----------------------------------------
36 checks: 35 passed, 0 failed, 1 skipped
VERIFY: PASS
```

The one skipped row is not a pass. The desktop smoke test needs a WebDriver for the app's webview, and macOS has none (ADR 0019). It runs in CI on Linux and Windows.

## 3. Measured numbers

These were measured on 2026-12-05 from commit `4086ba2`, the code after the review fixes, by `node scripts/measure.mjs --write`. The machine was an Apple M4 with 16 GB, running macOS 27.0.1 (arm64) and Node.js 26.9.0. The numbers are kept in `docs/measurements.json`. `docs/PERFORMANCE.md`, the README and the landing page's Table 2 all show the same run. `PERFORMANCE.md` describes the method.

| Measure                                              | Result                                                                                              | Budget                         |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------ |
| Installer (`Jolt_0.1.0_aarch64.dmg`)                 | 7,783,951 bytes (7.4 MB)                                                                            | 15 MB target, 25 MB limit: met |
| Frontend JavaScript loaded at start-up, uncompressed | 816,611 bytes (0.78 MB)                                                                             | 1.5 MB: met                    |
| Transform p95, 200-line reference snippet            | 0.127 ms over 2,000 runs                                                                            | 5 ms: met                      |
| Cold start to an interactive window                  | 357 ms median of 5 launches (1,114, 363, 347, 357 and 346 ms; the first ran with a cold disk cache) | reported only                  |
| Start to the first result on screen                  | 480 ms median                                                                                       | reported only                  |
| Idle memory, resident                                | 304.6 MB: app 104.3 MB, webview 104.2 MB, two Node.js runners 96.2 MB                               | reported only                  |
| Keystroke to result, live mode, warm runner          | 349 ms median, 350 ms p95 over 150 edits, of which 300 ms is live mode's pause after typing         | reported only                  |

Two notes on reading these. Idle memory counts shared memory once in each process, as task managers do. The two Node.js runners are the finished run, kept alive so values can be expanded, and the warm spare for the next run (ADR 0013). Only macOS was measured, because there is no Windows or Linux machine here; the script runs on all three.

## 4. Feature matrix

Every item of BUILD_BRIEF section 3. "Done" means built, tested and documented in the user guide.

### MUST, core experience (3.1)

| Item                                                                                          | Status | Notes                                                                                                                       |
| --------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| Two panes, results aligned to their lines; console with the originating line                  | done   | M2                                                                                                                          |
| Live mode with a debounce, manual mode on Cmd/Ctrl+Enter, both settings                       | done   | M2                                                                                                                          |
| TypeScript and JSX with no configuration; top-level `await`, ESM `import`, CommonJS `require` | done   | M1, conformance-tested on all three runtimes                                                                                |
| Per-tab runtime, name and version always visible, switching re-runs                           | done   | M2                                                                                                                          |
| Value inspector for every listed kind, with circular references and lazy expansion            | done   | M2. Holes in sparse arrays were shown as `undefined` until the M8 review fixed it                                           |
| Magic comments and logpoints                                                                  | done   | `//?` (ADR 0014)                                                                                                            |
| Errors inline at the original line and in the console                                         | done   | M2. In M8, stack mapping was fixed for data folders with non-ASCII user names                                               |
| Stop, automatic timeout, output flood protection                                              | done   | The timeout covers the code until it finishes. Timers that keep running afterwards stop at the next run (ADR 0016, roadmap) |
| Multiple tabs, the full session restored on restart                                           | done   | M3. Since M8, a session file that cannot be read is never overwritten                                                       |
| Command palette, every action by keyboard, a shortcuts reference                              | done   | One command registry (ADR 0023); the shortcuts reference is generated                                                       |

### MUST, packages, files and environment (3.2)

| Item                                                                               | Status | Notes                                                                               |
| ---------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------- |
| npm packages: missing imports detected and offered, optional auto-install, a panel | done   | One app-owned folder (ADR 0020). There is no cancel for a running install (roadmap) |
| Project mode, never modifying the project unless asked                             | done   | Monorepo parent `node_modules` folders are not walked (roadmap)                     |
| Environment variables: global, per tab, `.env`; stored locally, never logged       | done   | ADR 0021                                                                            |
| Snippets as plain files in a visible folder; search, insert, import, export        | done   |                                                                                     |
| Settings in a documented, hand-editable file                                       | done   | The settings reference is generated from the schema                                 |
| Themes: dark, light, follow system; one JSON file per theme; a themes folder       | done   |                                                                                     |
| Formatting on demand and on save                                                   | done   | dprint embedded within the budget (ADR 0008), or the project's own formatter        |

### Differentiators (3.3)

| Item                                         | Level  | Status   | Notes, or the reason for deferral                                                                                                                                                                                                              |
| -------------------------------------------- | ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime compare                              | MUST   | done     | ADR 0024                                                                                                                                                                                                                                       |
| Hard isolation, with Deno permission toggles | MUST   | done     | Process groups and Job objects (ADR 0016); toggles (ADR 0024)                                                                                                                                                                                  |
| Rich viewers and the full console API        | MUST   | done     | Table, JSON tree and HTTP response viewers; `console.table`, `group`, `time`, `count`, `assert`                                                                                                                                                |
| CLI: `jolt run <file>`                       | MUST   | done     | Also the main integration-test surface                                                                                                                                                                                                         |
| Benchmark mode                               | SHOULD | done     | Code that returns a promise is reported as not timed (roadmap)                                                                                                                                                                                 |
| Value history                                | SHOULD | done     | ADR 0025                                                                                                                                                                                                                                       |
| Type checking                                | SHOULD | deferred | Needs `typescript` (about 23 MB) downloaded on first use, plus a second long-lived worker per tab with its own protocol and lifecycle. Nothing else depends on it, and running code does not need it. Planned as the next milestone (ADR 0025) |
| Browser pane                                 | SHOULD | deferred | A frame next to the IPC bridge needs a security review proving frame isolation on all three webviews, and only WKWebView can be tested here (ADR 0025)                                                                                         |
| VS Code theme import                         | SHOULD | done     | Themes that use `include` are refused with a message (ADR 0025)                                                                                                                                                                                |
| AI assistant                                 | COULD  | deferred | It needs a provider interface, OS-keychain storage (a new dependency) and a design pass. It waits until after the first release, behind type checking (roadmap)                                                                                |

## 5. Newcomer tests

Section 7 asks for each of the five extension guides to be tested by a fresh subagent on the smallest model (`haiku`). Each worker got only the guide and the repository, worked in a scratch worktree, and was asked to add one new instance. All five passed without hints. The run was on 2026-12-05 in M6, and the details are in `docs/ai/NEWCOMER_TESTS.md`.

| Guide           | Task given                      | Result                     |
| --------------- | ------------------------------- | -------------------------- |
| Runtime adapter | An LLRT adapter                 | Passed; `pnpm verify` PASS |
| Output viewer   | A hex viewer for whole numbers  | Passed; `pnpm verify` PASS |
| Theme           | A built-in Solarized Dark theme | Passed; `pnpm verify` PASS |
| Setting         | `editor.highlightActiveLine`    | Passed; `pnpm verify` PASS |
| Command         | "Go to first line"              | Passed; `pnpm verify` PASS |

Each guide was then improved where its worker had hesitated.

## 6. Delegation

There were 38 delegated tasks (`docs/ai/DELEGATION_LOG.md`).

| Worker          | Model                      | Tasks | What they did                                                                                                                         |
| --------------- | -------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Claude subagent | `opus` (strongest)         | 14    | The transform (T-004), the managed Node.js install (T-008), and 12 reviews: Impeccable critiques, Ponytail reviews, the finish review |
| Claude subagent | `sonnet` (mid-tier)        | 12    | Feature work against merged contracts, a size spike, three rerouted guide drafts, DESIGN.md's website section, the M8 review          |
| Claude subagent | `haiku` (smallest)         | 5     | The five newcomer tests                                                                                                               |
| `agy`           | `gemini-4-hydrogen-high`   | 2     | The M6 consistency read and the M8 review, both read only                                                                             |
| `agy`           | `gemini-4-hydrogen-medium` | 2     | User-guide drafts                                                                                                                     |
| `agy`           | `gemini-4-hydrogen-low`    | 1     | The CI workflow                                                                                                                       |
| Web lookup      | `sonnet`, `haiku`          | 2     | The Contributor Covenant text; facts for the comparison page                                                                          |

Of the 38 tasks, 15 produced code or text that was merged; the other 23 were reviews, tests or spikes.

- **First-time merge rate:** 10 of the 15 (67%) merged without being sent back. Six merged unchanged. Four had small orchestrator fixes or decisions on top.
- **Merged after rework:** 2, both `agy` drafts whose claims did not all match the code.
- **Rerouted:** 3. The M6 guide drafts went from `agy` to `sonnet`: headless `agy` denied its own shell tool, and its permission-skipping flag was refused by this session's safety check (BUILD_BRIEF 13.4, step 6). After that, `agy` ran in plan mode, read only.
- **No reroute up a tier** was needed for two failed attempts.

Where each tool earned its keep:

- `agy` was most useful as an independent reader. The consistency read had 27 true findings of 28, and the M8 review found most of the window's races.
- `haiku` was the right choice for newcomer tests, because they measure the guides, not the model.
- Every worker's output was checked before it was merged. The checks caught invented facts in two drafts and one missing log row (T-034, found and added in M8).

## 7. Assumptions and decisions

`docs/HANDOFF.md` lists the 20 assumptions made without asking, each with where it is recorded. The main ones:

- Each `/goal` range was read as its milestones in order (ADRs 0002, 0017 and 0026).
- Placeholder product details: the `dev.jolt.desktop` identifier, `.example` URLs, MIT, and "The Jolt authors".
- Rust, Deno and the check tools were installed for the build without editing shell profiles.
- Windows paths are tested as text only.
- The measured numbers come from one Mac.
- The release workflow has never run.
- The updater is off.

These are the decisions, in `docs/adr/`:

| ADR  | Decision                                                                                      |
| ---- | --------------------------------------------------------------------------------------------- |
| 0001 | Record architecture decisions as MADR files                                                   |
| 0002 | Read the goal "milestone M0-1" as M0 then M1                                                  |
| 0003 | Build `jolt-transform` on Oxc, pinned exactly                                                 |
| 0004 | React state plus one tiny store helper                                                        |
| 0005 | Plain CSS, CSS Modules, tokens as custom properties                                           |
| 0006 | Native elements and WAI-ARIA patterns for UI primitives                                       |
| 0007 | Protocol frames on stdout with a per-process secret marker                                    |
| 0008 | Embed dprint-plugin-typescript within the size budget                                         |
| 0009 | Minimum runtimes: Node 22.12, Bun 1.2, Deno 2.0                                               |
| 0010 | Biome, markdownlint, cargo tools, zero-dependency scripts                                     |
| 0011 | Parse CLI arguments by hand                                                                   |
| 0012 | Seed DESIGN.md with Impeccable in M0, refresh after the M2 build                              |
| 0013 | One module per runner process, with a warm spare                                              |
| 0014 | The magic comment is a trailing `//?`                                                         |
| 0015 | Generate the TypeScript protocol types from Rust with ts-rs                                   |
| 0016 | Supervise runners with process-wrap, process groups and Job objects                           |
| 0017 | Read the goal "milestone M2-4" as M2, M3 then M4                                              |
| 0018 | Bundle the Atkinson Hyperlegible fonts (OFL-1.1)                                              |
| 0019 | Desktop smoke test with tauri-driver and a plain WebDriver client                             |
| 0020 | One app-managed package folder, found through each runtime's `node_modules` lookup            |
| 0021 | The app's files: JSON on disk, the settings schema in TypeScript                              |
| 0022 | Install Node.js for Jolt only, from nodejs.org, checked against SHASUMS256.txt                |
| 0023 | One command registry gives the palette entry, the shortcut and the menu item                  |
| 0024 | Runtime compare, output viewers, fetch responses and Deno permissions                         |
| 0025 | The SHOULD items of M4: two built, two moved to the roadmap, VS Code themes read              |
| 0026 | Read the goal "milestone M5-8" as M5, M6, M7 then M8                                          |
| 0027 | Website stack, and how the website shares the app instead of copying it                       |
| 0028 | Measure start-up, memory and typing latency inside the release app                            |
| 0029 | A tag-triggered release workflow that drafts, and an updater behind an off-by-default feature |

## 8. Human-only steps, in order

Exact commands are in `docs/HANDOFF.md`. None of these blocks the code.

After this report was written, the owner asked for steps 5 and 8 on the same day: `main` is pushed to <https://github.com/globalkonvict/jolt>, and the website is live at <https://jolt.sarthakwarlock.workers.dev>.

1. Choose the final name and domain, then edit `product.json`, the updater endpoint and the README's guide links.
2. Confirm the licence (MIT by default) and the copyright holder.
3. Choose a private contact address for security and conduct reports (`SECURITY.md`).
4. Optional: put Rust on your shell `PATH`.
5. Create a remote and push. CI then runs on Linux, macOS and Windows for the first time.
6. Get signing certificates: Apple Developer ID and notarisation; Windows Authenticode or Azure Artifact Signing.
7. Cut the first release. Push a `v0.1.0` tag, check the draft release's installers on clean machines, then publish it.
8. Deploy the website (Cloudflare Pages or any static host), after measuring again on the released commit.
9. Optional: turn on the updater (signing key, `latest.json`, and a "Check for updates" command).
10. AI tool accounts are only needed by contributors who want them.
11. On Linux, the system webview packages, if missing (one `sudo apt install` line).

## 9. Known issues and risks

Plainly, most important first:

- **Never run outside this Mac.** The Windows code paths (Job objects, drive-letter paths, Scoop and Chocolatey detection) and the Linux build are unit-tested only. The CI and release workflows have never run, because there is no remote. The first push is the first real test on those platforms.
- **The desktop smoke test is skipped on macOS** (ADR 0019), so the packaged app on macOS is checked by measurement mode, not by an end-to-end test.
- **Unsigned builds.** macOS and Windows warn before opening them until the owner signs them.
- **Timers after a run finishes are not limited.** A `setInterval` that spins after the code finished keeps a core busy until the next run, Stop, or closing the tab (ADR 0016). This is documented in the user guide. The CLI does limit them.
- **A force-killed app can leave a spinning runner.** A normal exit stops every runner, but a `SIGKILL` of the app does not stop a runner that is busy in a synchronous loop (ADR 0016).
- **Three review findings are recorded, not fixed** (`docs/ai/REVIEW_M8.md`, roadmap):
  - a package install cannot be cancelled;
  - a runtime that hangs at start can hold the session lock for up to 10 s;
  - two run requests for one tab within milliseconds can arrive out of order.
- **Workflow actions are pinned by tag, not by commit**, which is weaker against a compromised action. Pin them by commit once there is a remote to check against.
- **One measurement machine.** The reported numbers are from one Apple M4 and say nothing about slower machines or other systems. Idle memory is not read on Windows.
- **Deferred SHOULD and COULD items:** type checking, the browser pane and the AI assistant (section 4).
- **The updater is off.** Turning it on needs the owner's key and three code changes (ADR 0029).
- **`agy` ran only in read-only plan mode.** Its permission-skipping mode was refused by this environment's safety classifier, so it drafted and reviewed but never edited files.
