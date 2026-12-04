---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0011: Parse `jolt` CLI arguments by hand

## Context and Problem Statement

The `jolt` CLI (BUILD_BRIEF section 3.3) needs `run <file>` with a handful of flags (runtime, timeout, output format) plus `--help` and `--version`. Should it use an argument-parsing crate?

## Decision Drivers

- Smallest correct solution.
- Binary size and compile time.
- Help text a newcomer can edit.

## Considered Options

- Hand-written parsing over `std::env::args`
- clap
- A small parser crate (lexopt, pico-args)

## Decision Outcome

Chosen option: "Hand-written parsing", because the command surface is one subcommand and a few flags, which is about 60 lines of plain `match` with clear error messages, and no dependency.

### Consequences

- Good, because there are no dependencies and the code reads top to bottom.
- Bad, because shell completions and auto-generated help are not available.

### Confirmation

Revisit when the CLI has more than three subcommands or more than eight flags; at that point adopt clap (with the `derive` feature) in a superseding ADR.
