# AGENTS.md — rules for AI coding agents

This is the single rules file for every AI agent working in this repository (Claude Code, `agy`, or any other). `CLAUDE.md` imports it and `GEMINI.md` points to it. Human contributors start at `CONTRIBUTING.md`, which points back here for the code rules.

## What this repository is

Jolt is a desktop scratchpad where JavaScript or TypeScript runs as you type and each line's result appears beside it. Rust does parsing and instrumentation; user code runs in the Node.js, Bun or Deno already installed on the machine. The full specification is `BUILD_BRIEF.md`; build status is in `PROGRESS.md`.

## Layout

```text
apps/desktop/          Tauri app: src/ (React), src-tauri/ (thin Rust shell)
apps/website/          Astro + Starlight site (from M7)
crates/jolt-transform/ parsing, type stripping, instrumentation, source maps
crates/jolt-core/      runtimes, process supervision, protocol, persistence
crates/jolt-cli/       the `jolt` command-line binary
packages/harness/      zero-dependency JS that runs inside the user's runtime
packages/protocol/     generated TypeScript types (never edit by hand)
docs/                  architecture, ADRs, guides, AI working files
scripts/               verify and helper scripts
product.json           product name, identifier and URLs (rename = edit this file)
```

## Commands

| Task                 | Command                                                                           |
| -------------------- | --------------------------------------------------------------------------------- |
| Install everything   | `pnpm install`                                                                    |
| Check everything     | `pnpm verify` (prints a table and `VERIFY: PASS` or `VERIFY: FAIL`)               |
| Release-level checks | `pnpm verify --full`                                                              |
| Format               | `pnpm format`                                                                     |
| Rust only            | `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings` |

Every check writes its full log to `target/verify/<check>.log`.

## If you were given a task card

You are a worker. Your task card (`docs/ai/tasks/T-NNN.md`) is your whole assignment.

1. Change only the files the card lists under "You may change". Anything else is off limits, including this file.
2. Do not change the contracts the card names (types, traits, protocol messages, design tokens).
3. Do not add dependencies (npm packages or crates). Propose them in your report instead.
4. Run the acceptance commands on the card and report their real output. Do not claim a command passed unless you ran it and saw it pass.
5. Never weaken, skip, delete or mark as expected-to-fail a test, lint rule or budget to get to green. If something cannot pass, say so and say why.
6. Commit your work on your task branch with a Conventional Commit message. Never merge, push, rebase `main`, create remotes, or rewrite history.
7. Never read or copy secrets, `.env` files or anything outside the repository.
8. Finish with the "Report back" section of the card: what changed, commands run with results, open questions, proposed follow-ups.

## Code rules

- **Smallest correct solution.** Fewer dependencies, abstractions and lines. A plain function beats a framework.
- **Readable by someone with one year of experience.** If a construct needs a senior to explain it, rewrite it or document why it must be that way.
- **Every source file starts with a short header:** what this module does, why it exists, what it talks to.
- **Soft limits:** functions around 50 lines, files around 300 lines. Exceed them only with a comment saying why.
- **Comments explain why, not what.** No commented-out code. No TODO without a linked entry in `docs/ROADMAP.md`.
- **UI strings live in one module** so translation is possible later.
- **Rust:** no custom macros beyond derives; no lifetime or generic gymnastics in public APIs; errors are typed enums whose messages tell the user what to do next; `#![deny(missing_docs)]` on every crate; clippy warnings are errors; no `unsafe` without an ADR.
- **TypeScript:** `strict` on; no `any` without a justifying comment; TSDoc on every export; components do one thing.
- **Results are never wrong or stale.** A late result from an old run must never render. A crash in user code must never take down the app.
- **Privacy.** No telemetry, no accounts, no network calls except ones the user triggers.

## Git

- Conventional Commits (`type(scope): summary`), enforced by `.githooks/commit-msg` and the `lint: commit messages` check. Types: build, chore, ci, docs, feat, fix, perf, refactor, revert, style, test.
- Small, focused commits. `main` is always green. One branch and one worktree per task.
- Local commits only: never push, never add a remote, never rewrite `main`.

## Decisions

Significant choices are recorded as ADRs in `docs/adr/` (MADR format, template `docs/adr/0000-template.md`). Read the relevant ADRs before changing an area; do not silently reverse one.
