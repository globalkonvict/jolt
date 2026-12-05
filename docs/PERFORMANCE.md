# Performance

Jolt's speed and size budgets, how each is measured, and the latest numbers. A budget is never raised to make a check pass: a miss is reported with the measured number and its cause (BUILD_BRIEF section 0, rule 5).

## Gating budgets

`pnpm verify --full` fails when one of these is missed (`scripts/check-budgets.mjs`, BUILD_BRIEF section 3.4).

| Budget                                                                       | Limit                          | Measured | How it is measured                                                                                                                                      |
| ---------------------------------------------------------------------------- | ------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Installer for the host platform                                              | 15 MB target, 25 MB hard limit | 7.4 MB   | Size of the `.dmg` the release build makes (`target/release/bundle/`). The unpacked `Jolt.app` is 22.8 MB.                                              |
| JavaScript loaded at start-up, uncompressed                                  | 1.5 MB                         | 0.78 MB  | The entry chunk and its static imports, from Vite's build manifest. Vim keys, the native menu and the browser-preview recordings load only when needed. |
| Transform of the 200-line reference snippet (parse, strip types, instrument) | p95 of 5 ms                    | 0.129 ms | 2,000 runs of `crates/jolt-transform`'s budget example, release build. Criterion benchmarks: `cargo bench -p jolt-transform`.                           |

Measured on 2026-12-05 from commit `a8a0416` on the build machine: Apple M4, 16 GB, macOS 27.0.1, Rust 1.100.1. Installer sizes on Windows and Linux are checked by the same script when the release build runs there.

To measure again:

```sh
pnpm --filter desktop build:release
node scripts/check-budgets.mjs
```

```text
transform: p95 0.129 ms over 2000 runs, budget 5 ms: met
frontend JavaScript: 0.78 MB at start-up, budget 1.5 MB: met
installer: dmg/Jolt_0.1.0_aarch64.dmg 7.4 MB, within the 15 MB target, limit 25 MB: met
budgets: every budget is met
```

## Reported numbers

Cold start to an interactive window, idle memory, and keystroke-to-result latency with a warm runner are reported, not gating. `scripts/measure` measures them on the release build and writes them here; it is built in the release-readiness milestone (M8).

## Why it is fast and small

- **Nothing bundled.** No runtime and no browser engine in the installer ([why](architecture/no-bundled-runtime.md)).
- **Rust on the hot path.** Parsing, type stripping and instrumentation run in Rust with Oxc (ADR 0003), well under a millisecond for a typical scratch file.
- **A warm runner.** The next run's process is started ahead of time, so a run never waits for Node.js, Bun or Deno to start (ADR 0013).
- **A small window.** CodeMirror rather than Monaco, a few small stores rather than a state library (ADR 0004), CSS modules (ADR 0005), and the rarely used parts (Vim keys, the menu builder) loaded only when needed.
