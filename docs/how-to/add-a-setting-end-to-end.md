# How to add a setting the engine needs

Most settings only change the window, and one entry in the registry is enough ([ADR 0021](../adr/0021-app-files-and-settings.md)). This guide covers a setting that also changes how the Rust engine runs code. We follow one that already exists, `run.timeoutMs` (the time limit per run), from the registry to the timer.

## 1. Declare it

In `apps/desktop/src/settings/registry.ts` the entry gives the section, type, default and limits. Out-of-range values on load fall back to the default.

```ts
'run.timeoutMs': { section: 'run', kind: 'number', default: 5_000, min: 500, max: 600_000, step: 500 },
```

The label and help text go in `strings.settings` in `apps/desktop/src/strings.ts` under the same key. The type there fails to compile if you forget one. The settings page draws the row by itself.

## 2. Read it in the run loop

`apps/desktop/src/state/runLoop.ts` builds the `RunSpec`, the message that asks for a run. It reads `values['run.timeoutMs']` into the `timeoutMs` field. Other settings are read there too, such as `run.loopCap` and the `runtimes.deno*` permissions. `controller.ts` also reads the setting for benchmarks.

## 3. Cross the IPC boundary

`RunSpec` is defined once, in Rust: `crates/jolt-core/src/session.rs` (field `timeout_ms`, serialised as `timeoutMs`). `ts-rs` generates the TypeScript copy in `packages/protocol/src/ipc.ts`. Never edit that file by hand. Add a field in Rust, then regenerate:

```bash
cargo test -p jolt-core
git status packages/protocol
```

The changed `ipc.ts` appears. Commit it. `src/ipc/tauri.ts` passes the whole spec to the `run` command, and the command in `apps/desktop/src-tauri/src/main.rs` hands it on, so neither needs a change for a new field.

## 4. Use it in Rust

`Session::run` in `crates/jolt-core/src/session.rs` turns `spec.timeout_ms` into a `Duration`. When the deadline passes, it stops the runner with `StopReason::Timeout`. A new field goes the same way: read it where the run is set up, and keep the Tauri shell thin.

## 5. Tests to add at each layer

| Layer           | Where                                       | What it proves                                                                                   |
| --------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Registry        | `apps/desktop/src/settings/file.test.ts`    | Loading keeps valid values and replaces invalid ones with the default; add a case for yours.     |
| Run loop        | `apps/desktop/src/state/controller.test.ts` | The spec sent to the fake `Ipc` carries the setting (see how `answer` receives the `RunSpec`).   |
| Engine          | `crates/jolt-core/tests/session.rs`         | `a_runaway_loop_times_out_and_the_tab_runs_again_at_once` sets `timeout_ms` and checks the stop. |
| Browser preview | `apps/desktop/src/ipc/preview.test.ts`      | The recorded run still replays. A recording ignores the setting, so say so in a comment.         |

## 6. Refresh the generated references

```bash
cd apps/desktop
pnpm reference
```

This rewrites `docs/reference/settings.md` from the registry. If you changed the Rust types, run `cargo test -p jolt-core` as above, and update `docs/reference/ipc.md` by hand if the `run` command changed. Finish with `pnpm verify`. The row `contracts: generated types up to date` fails when a generated file is stale.
