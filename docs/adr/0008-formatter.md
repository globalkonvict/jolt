---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0008: Embed dprint-plugin-typescript for formatting, within the size budget

## Context and Problem Statement

BUILD_BRIEF section 3.2 asks for format-on-demand and optional format-on-save "using an embedded Rust formatter if it fits the size budget; otherwise use a formatter found in the project or app package cache". The installer target is 15 MB (hard limit 25 MB).

## Decision Drivers

- Formatting must work offline with no setup.
- The installer size budget.
- Output that matches what JavaScript developers expect.

## Considered Options

- Embed `dprint-plugin-typescript` (pure Rust, MIT, the formatter behind `deno fmt`)
- Embed an Oxc formatter, sharing the transform's parser
- No embedded formatter: run Prettier or Biome found in the project or the app package cache
- Embed Biome's formatter crates

## Decision Outcome

Chosen option: "Embed `dprint-plugin-typescript`", because it is a mature, published, MIT-licensed Rust formatter for JavaScript, TypeScript and JSX that works offline, with a project-or-cache formatter as the fallback the brief describes.

- In project mode, if the project has a Prettier or Biome configuration and that tool installed, format with the project's tool so output matches the project. Otherwise use the embedded formatter.
- Size rule: when formatting lands in milestone M3, measure the installer with and without the formatter. If the embedded formatter pushes the installer over the 15 MB target, drop it, use Prettier from the app package cache (installed on first use, with consent), and supersede this ADR with the numbers.

### Consequences

- Good, because formatting works on first launch, offline.
- Bad, because `dprint-plugin-typescript` parses with SWC, so the app carries a second parser next to Oxc. T-002 measured SWC's size cost (see ADR 0003); the M3 measurement is the final word.

### Confirmation

`scripts/measure` reports the installer size with the formatter; the size rule above is applied in M3.

## Pros and Cons of the Options

### Oxc formatter

- Good, because it would share the transform's parser.
- Bad, because it is not published as a usable crate: `oxc_formatter` on crates.io is a 0.0.0 placeholder (checked 2026-12-04).

### Project or cache formatter only

- Good, because it adds nothing to the installer.
- Bad, because formatting would fail offline on a fresh install with no project.

### Biome formatter crates

- Bad, because Biome's crates are internal to its CLI and not intended as a stable library API.
