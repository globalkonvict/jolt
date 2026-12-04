---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0003: Build `jolt-transform` on Oxc, pinned to an exact version

## Context and Problem Statement

`jolt-transform` parses user code, strips TypeScript, instruments expressions and produces source maps (BUILD_BRIEF sections 4.1 and 6.2). The brief prefers Oxc over SWC and asks for the choice to rest on binary size and API stability.

## Decision Drivers

- Installer budget: 15 MB target, 25 MB hard limit.
- Transform p95 of 5 ms or less for the 200-line reference snippet.
- API a newcomer can follow; how often upgrades break us.

## Considered Options

- Oxc (`oxc` umbrella crate: parser, semantic, transformer, codegen)
- SWC (`swc_core` with the ECMAScript parser, TypeScript strip and codegen features)

## Decision Outcome

Chosen option: "Oxc", because the size difference is small (measured below), its API is markedly simpler, and it is the brief's stated preference.

Oxc is pinned with `=` to one exact version in the workspace `Cargo.toml`. Upgrades are deliberate commits that re-run the transform tests and benchmark.

### Measurements (task T-002, 2026-12-04, re-checked by the orchestrator)

Minimal release binaries that read TSX on stdin, strip types, keep JSX and print JavaScript. Release profile: `opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`, `panic = "abort"`; Rust 1.100.1, macOS arm64.

|                                   | Hello-world baseline | Oxc 0.161.0                       | SWC (`swc_core` 85.2.1) |
| --------------------------------- | -------------------- | --------------------------------- | ----------------------- |
| Binary size                       | 285,920 B            | 2,141,248 B                       | 1,958,864 B             |
| Added over baseline               | 0                    | 1,855,328 B (1.77 MiB)            | 1,672,944 B (1.60 MiB)  |
| Clean release build               | 1.4 s                | 28.2 s                            | 22.7 s                  |
| Breaking releases, last 12 months |                      | 60 (a new 0.x minor about weekly) | 36 (new majors)         |

Both produced correct output for the same input. Oxc needed one option (`jsx: JsxOptions::disable()`) to keep JSX; SWC needed a source map, globals, two marks, a resolver pass, the strip pass and a hand-built emitter.

### Consequences

- Good, because Oxc's single umbrella crate and linear parse → semantic → transform → codegen flow are easy to read, and its semantic analysis (scopes, symbols) is what instrumentation needs.
- Good, because Oxc costs about 0.18 MB more than SWC, which is about 1% of the installer target.
- Bad, because Oxc breaks its API about weekly. Pinning an exact version and upgrading deliberately contains this.
- Bad, because the embedded formatter chosen in ADR 0008 parses with SWC, so the app may carry both parsers. ADR 0008's size rule decides in M3 whether the formatter stays.

### Confirmation

The transform benchmark (`cargo bench -p jolt-transform`) shows a p95 of 5 ms or less on the reference snippet in M1, and `scripts/measure` reports the installer size in M8.

## More Information

Spike sources: throwaway crates in the session scratch folder, described in `docs/ai/tasks/T-002.md`. The numbers above are the only evidence used; re-run the spike before revisiting.
