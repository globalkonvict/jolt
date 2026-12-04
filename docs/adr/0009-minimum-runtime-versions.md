---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0009: Minimum supported runtimes are Node.js 22.12, Bun 1.2 and Deno 2.0

## Context and Problem Statement

Jolt runs user code in runtimes already installed on the machine (BUILD_BRIEF section 5.1). Detection must label older versions as unsupported, with a reason. We need a minimum for each runtime.

## Decision Drivers

- The harness must behave identically on all three runtimes (section 4.1).
- Support what developers actually have installed, without carrying fixes for end-of-life versions.
- Every minimum must be testable on CI.

## Considered Options

- Oldest version still maintained by each project
- Latest version only
- Oldest version that has the features the harness needs

## Decision Outcome

Chosen option: a mix of the first and third: the oldest maintained line that also has the features the harness needs.

| Runtime | Minimum | Why this version                                                                                                                                                           |
| ------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js | 22.12   | Oldest LTS line still maintained (until April 2027). 22.12 loads ES modules from `require` without a flag, so CommonJS and ESM interoperate the same way as on newer Node. |
| Bun     | 1.2     | First release line with the Node compatibility (`node:` built-ins, `process`, `module.createRequire`) the harness relies on, on all three operating systems.               |
| Deno    | 2.0     | Deno 2 added full `node:` built-in, `process` and npm compatibility; Deno 1.x needs different code paths.                                                                  |

Versions below the minimum are listed in the runtime picker as unsupported, with the minimum and a link to upgrade instructions; they are never used to run code.

### Consequences

- Good, because one harness file serves all supported versions without version checks.
- Bad, because a user on Node 20 must upgrade (Node 20 reached end of life in April 2026).

### Confirmation

The minimums live in one table in `jolt-core`'s runtime module, with a unit test per runtime. If M1 work shows the harness needs a newer feature, raise the minimum in a superseding ADR rather than adding a version branch.
