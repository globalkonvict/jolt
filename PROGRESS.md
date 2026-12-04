# Progress

Where the build stands. `BUILD_BRIEF.md` says what to build; this file says how far it has got. Read it at the start of every turn.

## Current state

- **Run scope:** this run covers milestones M2, M3 and M4, in order (ADR 0017). Earlier run: M0 and M1 (ADR 0002). M5 and later are not started.
- **Active milestone:** M2, on branch `milestone/m2`.
- **Next action:** Impeccable shape brief for the main window, then the app session engine in `jolt-core`.

## Milestones

| Milestone                          | Status                                | Gate commit |
| ---------------------------------- | ------------------------------------- | ----------- |
| M0 — Foundations                   | done                                  | `831cf12`   |
| M1 — Engine without UI             | done                                  | `0aeff2a`   |
| M2 — App shell and live loop       | in progress                           |             |
| M3 — Everyday features             | not started                           |             |
| M4 — Differentiators               | not started                           |             |
| M5 — Design and accessibility pass | not started                           |             |
| M6 — Documentation                 | not started                           |             |
| M7 — Website                       | not started                           |             |
| M8 — Release readiness and audit   | not started                           |             |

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

- [ ] Run scope recorded (ADR 0017)
- [ ] Impeccable shape brief for the main window
- [ ] App session engine in `jolt-core`: per-tab warm runners, run IDs, stop, timeout, expand
- [ ] IPC contract types generated for TypeScript
- [ ] Tauri app: thin commands over the core crates, minimum capabilities, strict CSP
- [ ] Editor (CodeMirror 6) with results aligned to their lines and change bars
- [ ] Console panel with originating lines
- [ ] Value inspector (expandable tree, lazy expansion)
- [ ] Errors inline at the original line and in the console
- [ ] Live and manual modes (debounce, Ctrl/Cmd+Enter)
- [ ] Stop button and timeout
- [ ] Runtime picker with name and version; switching re-runs
- [ ] Browser-preview mode (`pnpm dev:web`) backed by recorded fixtures
- [ ] Frontend tests (Vitest), web end-to-end tests (Playwright) with accessibility checks, wired into `pnpm verify`
- [ ] Impeccable critique and audit of the main window, findings fixed
- [ ] Ponytail review of the M2 diff, findings acted on
- [ ] Gate: `pnpm verify` PASS after the last M2 commit, merged to `main`

## Decisions and assumptions

ADR index: `docs/adr/README.md`. Assumptions for the owner: `docs/HANDOFF.md`.
