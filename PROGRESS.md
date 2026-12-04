# Progress

Where the build stands. `BUILD_BRIEF.md` says what to build; this file says how far it has got. Read it at the start of every turn.

## Current state

- **Run scope:** milestones M0 then M1 (ADR 0002). M2 and later are not started in this run.
- **Active milestone:** M1 — Engine without UI (M0 gated and merged to `main`).
- **Next action:** M1 contracts first (protocol types, runtime adapter trait), then transform, harness, supervision and `jolt run`.

## Milestones

| Milestone                          | Status                                | Gate commit |
| ---------------------------------- | ------------------------------------- | ----------- |
| M0 — Foundations                   | in progress                           |             |
| M1 — Engine without UI             | not started                           |             |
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

## Decisions and assumptions

ADR index: `docs/adr/README.md`. Assumptions for the owner: `docs/HANDOFF.md`.
