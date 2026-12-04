# Desktop IPC reference

How the desktop app's window talks to its Rust side. The window cannot start processes, so it asks the Rust side through five Tauri commands. Everything about a run (the runner process, the timeout, cleanup) lives in `jolt_core::session`; the commands in [`apps/desktop/src-tauri/src/main.rs`](../../apps/desktop/src-tauri/src/main.rs) only pass requests through.

The frontend calls them through one module, [`apps/desktop/src/ipc/`](../../apps/desktop/src/ipc/), whose `Ipc` interface has two implementations:

| Implementation | Used                                      | Backed by                                                       |
| -------------- | ----------------------------------------- | --------------------------------------------------------------- |
| `tauri.ts`     | in the desktop app                        | the commands below                                              |
| `preview.ts`   | in a browser (`pnpm dev:web`, Playwright) | runs recorded from the real engine (`fixtures/recordings.json`) |

Types are generated from Rust into [`packages/protocol/src/ipc.ts`](../../packages/protocol/src/ipc.ts) (run events are in `protocol.ts`, described in [protocol.md](protocol.md)).

## Commands

| Command     | Arguments                                 | Returns              | What it does                                                                                    |
| ----------- | ----------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------- |
| `runtimes`  | none                                      | `Installed[]`        | Finds Node.js, Bun and Deno and remembers them for `run`. Slow: starts each runtime once.       |
| `run`       | `spec: RunSpec`, `events: Channel<Event>` | `RunStart`           | Transforms and runs a tab's code. Events of this run, and only this run, stream on `events`.    |
| `stop`      | `tab`                                     | nothing              | Stops the tab's run, if one is going. Its events end with `stopped` (reason `user`).            |
| `expand`    | `tab`, `runId`, `handle`                  | nothing, or an error | Asks the run for one more level of a truncated value. The reply arrives as an `expanded` event. |
| `close_tab` | `tab`                                     | nothing              | Stops the tab's run and its warm spare runner.                                                  |

Every command runs off the main thread (`#[tauri::command(async)]`), so a slow runtime scan never freezes the window.

### `RunSpec`

| Field                    | Meaning                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `tab`                    | The tab's id. Each tab has its own runner.                                          |
| `code`                   | The code exactly as typed.                                                          |
| `filename`               | Name in stacks, such as `scratch.ts`. Its extension picks TypeScript or JavaScript. |
| `folder`                 | Folder the code runs in; `null` means the home folder.                              |
| `runtime`, `runtimePath` | Which detected runtime to use. Anything not in the `runtimes` list is refused.      |
| `logpoints`              | Extra 1-based lines to report.                                                      |
| `timeoutMs`              | Wall-clock limit; the run is stopped with reason `timeout` after it.                |
| `loopCap`                | Values one line may report per run; the rest are counted.                           |

### `RunStart`

- `{ status: "started", runId, warnings }`: the run started. Every event carries `runId`. `warnings` are problems that do not stop the code, such as a `//?` on a line with nothing to report.
- `{ status: "syntaxError", problems }`: nothing ran. Each problem has a message, line and column in the original code.

A rejected `run` (for example, the runtime was uninstalled) carries a message that says what to do next.

## Rules the frontend relies on

- **A new run replaces the old one.** `run` on a tab stops that tab's previous run first. Its late events still arrive on the old channel; the frontend drops them because each request has its own token and channel (`apps/desktop/src/state/run.ts`).
- **Lines are original lines.** Values, errors, console calls and stack frames are mapped back to the code as typed before they are sent.
- **The app cleans up.** Closing the window stops every runner (`RunEvent::Exit`), and runners are killed with their whole process group (ADR 0016).
