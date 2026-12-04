---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0013: One module per runner process, with a warm spare

## Context and Problem Statement

Every keystroke in live mode can start a run (BUILD_BRIEF section 6.1). A run must start fast, must never see state left by an earlier run, and must be killable. Top-level `await`, ESM `import` and CommonJS `require` must all work (section 3.1), on Node.js, Bun and Deno. How does a run reach the runtime?

## Decision Drivers

- Results are never wrong or stale: no state may leak between runs.
- Keystroke-to-result latency must not include runtime start-up.
- Identical behaviour on all three runtimes, with no runtime-specific harness code.

## Considered Options

- One long-lived process per tab that evaluates each run in a fresh context (`vm` module or equivalent)
- One process per run, started on demand
- One process per run, started ahead of time (a warm spare)

## Decision Outcome

Chosen option: "One process per run, started ahead of time", because it gives full isolation with no start-up cost on the hot path, and needs nothing beyond what every runtime has.

How it works:

1. The supervisor keeps one idle runner per tab: the runtime running `harness.mjs`, which has sent `ready` and waits for a command on stdin.
2. For a run, `jolt-transform` turns the user's code into an ES module, which Jolt writes to a private temporary folder as `run-<id>.mjs`. The supervisor sends the idle runner a `run` command naming that file, then starts the next idle runner straight away.
3. The harness imports the module. Relative imports were rewritten to absolute `file://` URLs by the transform, because the module does not live next to the user's file. Jolt never writes into the user's folder (section 3.2).
4. `require`, `__filename` and `__dirname` are globals the harness defines with `module.createRequire`, pointing at the user's folder, so CommonJS works in an ES module on all three runtimes. The transform rewrites the user's free references to them as `globalThis.require`, `globalThis.__filename` and `globalThis.__dirname`, because Bun gives every ES module its own versions that point at the module's own file in the temporary folder, which would hide the harness's globals.
5. After `finished`, the runner stays alive so the UI can expand truncated values and timers can keep reporting. It is killed when the next run starts, on Stop, on timeout, on flood, or when the tab closes. The CLI instead closes the runner's stdin after `finished`; the harness then stops listening, so the process exits on its own once timers and other pending work are done, as `node file.js` would.
6. Bare package imports resolve as the runtime resolves them from the temporary folder, so in M1 they fail with the runtime's "cannot find package" error. Package installs and resolution arrive in M3 (section 5.3), together with the adapter's install command, whose shape depends on the package-environment and Deno-resolution decisions made then.

Runtime commands:

| Runtime | Command                                        | Why the flags                                                                                                                            |
| ------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js | `node harness.mjs`                             |                                                                                                                                          |
| Bun     | `bun harness.mjs`                              |                                                                                                                                          |
| Deno    | `deno run --allow-all --no-prompt harness.mjs` | User code runs with the user's own privileges (section 4.4); permission toggles arrive in M4. No prompts because stdin carries commands. |

### Consequences

- Good, because a run never sees globals, module caches or timers from an earlier run.
- Good, because the harness is one file with no runtime checks.
- Bad, because each tab costs one idle runtime process (about 40 to 60 MB for Node.js). Measured and reported in `docs/PERFORMANCE.md` (M8).
- Bad, because bare imports wait for M3.

### Confirmation

The conformance suite (`crates/jolt-core/tests/conformance.rs`) runs the same snippets on every installed runtime, including top-level `await`, `require`, a relative import and a stale-state check (a global set by one run is absent in the next).

## Pros and Cons of the Options

### Long-lived process with a fresh context per run

- Good, because no extra process.
- Bad, because `vm` contexts differ between runtimes (Deno has none), module caches and timers leak between runs, and a runaway loop still forces a kill and a cold start.

### One process per run, on demand

- Good, because simplest.
- Bad, because every run pays runtime start-up (tens of milliseconds for Node.js, more for Deno), which the brief rules out (section 6.4).
