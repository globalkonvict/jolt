---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0015: Generate the TypeScript protocol types from Rust with ts-rs

## Context and Problem Statement

The run protocol is used by Rust (the supervisor and CLI), by the harness (JavaScript in the user's runtime) and by the frontend (TypeScript, M2). Written twice, the copies drift, and a drift is a wrong or missing result. Which side is the source, and how is the other produced?

## Decision Drivers

- One definition, checked by the compilers on both sides.
- A stale copy must fail `pnpm verify`, not show up at run time.
- Small: no schema language or build step a newcomer must learn.

## Considered Options

- Rust types as the source, TypeScript generated with ts-rs
- A JSON Schema as the source, both sides generated
- TypeScript as the source, Rust written by hand to match

## Decision Outcome

Chosen option: "Rust types with ts-rs", because the Rust types are needed anyway for serde, ts-rs reads the same serde attributes, and generation runs as part of `cargo test`.

- The types live in `crates/jolt-core/src/protocol.rs` and are exported to `packages/protocol/src/protocol.ts` (the export folder is set in `.cargo/config.toml`). (Amended 2026-12-05 after the M6 consistency read: the desktop app's IPC types, from several `jolt-core` modules, are exported the same way to `packages/protocol/src/ipc.ts`.) Rust doc comments become TSDoc.
- The harness is plain JavaScript (it runs unbuilt in the user's runtime); its JSDoc types import from `@jolt/protocol` and are checked by `tsc` with `checkJs`.
- `pnpm verify` row `contracts: generated types up to date` fails if running the tests changed the generated file, which means a Rust change was committed without its regenerated TypeScript.
- ts-rs is a dev-time code generator; it adds nothing to the shipped binary beyond trait impls the linker drops when unused.

### Consequences

- Good, because a protocol change is one Rust edit plus `cargo test`.
- Bad, because the generated TypeScript is not formatted by Biome (excluded in `biome.json`), since its layout is ts-rs's.

### Confirmation

The verify row above, plus `typecheck: packages` over the harness.

## Pros and Cons of the Options

### JSON Schema as the source

- Good, because language-neutral.
- Bad, because it adds a schema language and two generators, and serde attributes still have to match the schema by hand.

### TypeScript as the source

- Good, because the frontend team reads it first.
- Bad, because nothing checks that the hand-written Rust matches.
