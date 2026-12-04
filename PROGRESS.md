# Progress

Where the build stands. `BUILD_BRIEF.md` says what to build; this file says how far it has got. Read it at the start of every turn.

## Current state

- **Run scope:** milestones M0 then M1 (ADR 0002). M2 and later are not started in this run.
- **Active milestone:** none. M0 and M1 are gated and merged to `main`; this run ends here.
- **Next action:** M2 (app shell and live loop) in a later run, after the owner's human-only steps in `docs/HANDOFF.md`.

## Milestones

| Milestone                          | Status                                | Gate commit |
| ---------------------------------- | ------------------------------------- | ----------- |
| M0 — Foundations                   | done                                  | `831cf12`   |
| M1 — Engine without UI             | done                                  | `0aeff2a`   |
| M2 — App shell and live loop       | not started (out of this run's scope) |             |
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

## Decisions and assumptions

ADR index: `docs/adr/README.md`. Assumptions for the owner: `docs/HANDOFF.md`.
