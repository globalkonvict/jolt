# Architecture

How Jolt is put together, for someone about to change it. It explains the parts, what happens between a keystroke and a result, and which processes exist. The decisions behind each choice are in [docs/adr/](../adr/README.md).

## The idea in five sentences

You type JavaScript or TypeScript in the window. After a short pause, Rust parses your code and rewrites it so that each line reports its own value. That rewritten module runs in a fresh process of the Node.js, Bun or Deno already on your computer. A small script that Jolt loads into that process, the harness, sends each result back as a structured message. The window shows each result beside the line that produced it, and drops anything that belongs to an older run.

## Components

```mermaid
flowchart LR
  subgraph Window["Window (system webview)"]
    UI["React + CodeMirror<br/>apps/desktop/src"]
    IPC["ipc module<br/>tauri.ts / preview.ts"]
    UI --> IPC
  end
  subgraph App["Desktop app process (Rust)"]
    Shell["Tauri shell<br/>apps/desktop/src-tauri"]
    Core["jolt-core<br/>session, supervisor, runtimes,<br/>packages, persistence"]
    Transform["jolt-transform<br/>Oxc: parse, instrument,<br/>strip types, source map"]
    Shell --> Core
    Core --> Transform
  end
  CLI["jolt CLI<br/>crates/jolt-cli"] --> Core
  IPC -- "invoke + Channel" --> Shell
  Core -- "spawn, stdin commands" --> Runner
  Runner -- "framed events on stdout" --> Core
  subgraph Runner["Runner process (your runtime)"]
    Harness["harness.mjs<br/>packages/harness"]
    Module["your code, as run-N.mjs"]
    Harness --> Module
  end
```

| Part             | Where                     | What it does                                                                                                                                                                                |
| ---------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Window           | `apps/desktop/src/`       | The editor, the results column, the panels and the settings. State lives in small stores (ADR 0004); all text is in `strings.ts`.                                                           |
| `ipc` module     | `apps/desktop/src/ipc/`   | The only way the window reaches the backend. `tauri.ts` calls the Rust commands; `preview.ts` replays recorded runs so the whole window works in a browser (browser-preview mode).          |
| Tauri shell      | `apps/desktop/src-tauri/` | Thin Rust commands over `jolt-core` ([IPC reference](../reference/ipc.md)), the native menu, and the capability and CSP settings ([security model](security.md)).                           |
| `jolt-core`      | `crates/jolt-core/`       | Everything shared by the app and the CLI: runtime detection and adapters, the session and its runs, process supervision, packages, the managed Node.js, settings files and snippets.        |
| `jolt-transform` | `crates/jolt-transform/`  | Turns your code into an ES module that reports its own results, with a source map so errors point at your lines (ADR 0003).                                                                 |
| Harness          | `packages/harness/`       | Zero-dependency JavaScript that runs inside your runtime. It loads the module, captures values, console calls and errors, and frames them as events ([protocol](../reference/protocol.md)). |
| Protocol types   | `packages/protocol/`      | TypeScript types generated from the Rust types with `ts-rs`, so both sides agree (ADR 0015). Never edited by hand.                                                                          |
| `jolt` CLI       | `crates/jolt-cli/`        | Runs a file through the same engine and prints each line's result ([CLI reference](../reference/cli.md)). The quickest way to see what the engine does.                                     |

## One run, from keystroke to result

```mermaid
sequenceDiagram
  participant E as Editor
  participant C as Controller and run loop
  participant S as Tauri shell
  participant Se as Session (jolt-core)
  participant T as jolt-transform
  participant R as Runner (harness)
  E->>C: edit (code changed)
  Note over C: live mode waits for a pause<br/>(run.debounceMs, 300 ms)
  C->>S: run(spec) with a new token
  S->>Se: run(spec, events channel)
  Se->>T: transform(code)
  T-->>Se: module + source map
  Se->>Se: write run-N.mjs to the private run folder
  Se->>R: {"type":"run"} on stdin (runner already warm)
  Se->>Se: start the next spare runner
  R-->>Se: ready, value, console, error ... (framed lines)
  Se-->>S: events, positions mapped back to your lines
  S-->>C: events on the Channel
  Note over C: events with an old token are dropped
  C-->>E: results beside their lines
  R-->>Se: finished
  Se-->>C: finished (or stopped: timeout, flood, crash)
```

What each step guarantees:

1. **A run has a number.** The run loop gives every run a token and the session numbers it. An event from an older run never renders, so results are never stale. A run asked for while another is still being prepared wins, and the older one is never sent.
2. **No start-up cost.** One runner per tab is started ahead of time and waits on stdin (`spare.rs`, ADR 0013). A run takes it and a new spare starts at once.
3. **A fresh process every run.** Nothing leaks from one run into the next. After `finished` the runner stays alive, so the inspector can ask it to expand a large value and timers can keep reporting. It is killed when the next run starts, on Stop, on timeout or when the tab closes.
4. **Your code cannot forge an event.** Events travel as marked lines on stdout. The marker includes a random nonce that the harness reads from its environment and deletes before your code loads (ADR 0007). Anything else on stdout is your output.
5. **Errors point at your code.** Stack positions in the generated module are mapped back through the source map to your lines (`stacks.rs`).
6. **Limits are enforced outside the runner.** The session stops a run that passes its time limit (`run.timeoutMs`, 5 seconds by default) or prints more than 4 MiB in a second, and reports why (ADR 0016).

## Processes

```mermaid
flowchart TB
  App["Jolt app (one process)<br/>Rust + system webview"]
  subgraph Tab1["Tab 1"]
    R1["runner: node harness.mjs<br/>(own process group or Job object)"]
    S1["spare runner, waiting"]
  end
  subgraph Tab2["Tab 2, comparing runtimes"]
    R2a["runner: node"]
    R2b["runner: bun"]
    R2c["runner: deno run --allow-all"]
  end
  Kids["child processes your code starts"]
  App --> R1
  App --> S1
  App --> R2a
  App --> R2b
  App --> R2c
  R1 --> Kids
```

- **One app process.** The Rust side and the webview live in one desktop app process. The window can only call the commands the shell defines.
- **Runner processes.** Each tab has a runner, plus one started ahead of time. A tab that compares runtimes has one per runtime (ADR 0024). A runner is your runtime running `harness.mjs`, started from a private run folder, `<app data>/packages/.runs/` (the `jolt` command uses the system temporary folder).
- **Whole trees are killed.** Every runner leads its own process group (Linux, macOS) or Job object (Windows). Stopping a run kills the group, so anything your code started dies with it. If Jolt itself dies, the harness notices within 250 ms and ends its group (ADR 0016).
- **Your permissions.** Runners run with your own user's permissions, as if you ran the code in a terminal. Deno can be limited with its permission switches in Settings (ADR 0024). The [security model](security.md) has the details.
- **Package installs** run npm or Bun in a package folder of the app's own, never in your project, with install scripts off unless you turn them on (ADR 0020).

## Where state lives

| What                                | Where                                                | Notes                                                                                             |
| ----------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Open tabs, their code and layout    | `session.json` in the app's data folder              | Written atomically; readable only by you (ADR 0021).                                              |
| Settings                            | `settings.json` in the app's data folder             | Tolerant JSON; an invalid value falls back to its default ([settings](../reference/settings.md)). |
| Environment variables for every tab | `env.json` in the app's data folder, as `.env` lines | Readable only by you; values are never logged.                                                    |
| Snippets                            | the snippets folder (Settings)                       | Plain files, one per snippet.                                                                     |
| Themes                              | the themes folder (Settings)                         | Jolt or VS Code theme files ([add a theme](../how-to/add-a-theme.md)).                            |
| Packages your code imports          | the app's package folder                             | Shared by every tab not in a project folder (ADR 0020).                                           |
| A run's generated module            | the run folder, `.runs/` in the package folder       | Removed when the app exits.                                                                       |

## Read next

- [Security model](security.md): what the window and your code can and cannot do.
- [Why Jolt bundles no runtime](no-bundled-runtime.md).
- [Platform webview differences](webview-differences.md).
- [Glossary](glossary.md).
- [Protocol reference](../reference/protocol.md) and [IPC reference](../reference/ipc.md).
