# Desktop IPC reference

How the desktop app's window talks to its Rust side. The window cannot start processes, so it asks the Rust side through Tauri commands. Everything about a run (the runner process, the timeout, cleanup) lives in `jolt_core::session`, and the rules for files live in `jolt_core::appdata` and `jolt_core::snippets`. The commands in [`apps/desktop/src-tauri/src/main.rs`](../../apps/desktop/src-tauri/src/main.rs) and [`files.rs`](../../apps/desktop/src-tauri/src/files.rs) only pass requests through.

The frontend calls them through one module, [`apps/desktop/src/ipc/`](../../apps/desktop/src/ipc/), whose `Ipc` interface has two implementations:

| Implementation | Used                                      | Backed by                                                       |
| -------------- | ----------------------------------------- | --------------------------------------------------------------- |
| `tauri.ts`     | in the desktop app                        | the commands below                                              |
| `preview.ts`   | in a browser (`pnpm dev:web`, Playwright) | runs recorded from the real engine (`fixtures/recordings.json`) |

Types are generated from Rust into [`packages/protocol/src/ipc.ts`](../../packages/protocol/src/ipc.ts) (run events are in `protocol.ts`, described in [protocol.md](protocol.md)).

## Commands

| Command     | Arguments                                 | Returns              | What it does                                                                                                                                                                            |
| ----------- | ----------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runtimes`  | `pinned: [id, path][]`                    | `Installed[]`        | Finds Node.js, Bun and Deno and remembers them for `run`: pinned paths first, then the Node.js the app installed (`foundBy: "managed"`), then the rest. Slow: starts each runtime once. |
| `run`       | `spec: RunSpec`, `events: Channel<Event>` | `RunStart`           | Transforms and runs a tab's code. Events of this run, and only this run, stream on `events`.                                                                                            |
| `stop`      | `tab`                                     | nothing              | Stops the tab's run, if one is going. Its events end with `stopped` (reason `user`).                                                                                                    |
| `expand`    | `tab`, `runId`, `handle`                  | nothing, or an error | Asks the run for one more level of a truncated value. The reply arrives as an `expanded` event.                                                                                         |
| `close_tab` | `tab`                                     | nothing              | Stops the tab's run and its warm spare runner.                                                                                                                                          |

### Files and dialogs

| Command          | Arguments                | Returns           | What it does                                                                                                                                |
| ---------------- | ------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_paths`      | none                     | `AppPaths`        | The data folder, the themes folder and the default snippets folder.                                                                         |
| `load_file`      | `name`                   | text or `null`    | Reads `settings.json`, `session.json`, `env.json` or `session.unreadable.json` from the data folder. Any other name is refused.             |
| `save_file`      | `name`, `text`           | nothing           | Replaces one of those files atomically. All but `settings.json` are readable by the user only (ADR 0021).                                   |
| `user_themes`    | none                     | `UserTheme[]`     | The `.json` files in the themes folder, and each theme folder's `theme.json` (as `<folder>/theme.json`), as text. The frontend checks them. |
| `theme_font`     | `path`                   | bytes             | A font file from a theme folder; `path` is `<folder>/<file>`. Refuses anything else (ADR 0031).                                             |
| `snippets`       | `folder`                 | `Snippet[]`       | The code files in the snippets folder, with their text.                                                                                     |
| `save_snippet`   | `folder`, `name`, `text` | nothing           | Saves a snippet. Names are plain file names ending in `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` or `.mts`.                                       |
| `remove_snippet` | `folder`, `name`         | nothing           | Deletes a snippet.                                                                                                                          |
| `import_snippet` | `folder`                 | name or `null`    | Opens a file dialog and copies the chosen file in, renaming it if the name is taken. `null` when cancelled.                                 |
| `export_snippet` | `folder`, `name`         | `true` or `false` | Opens a save dialog and copies the snippet there. `false` when cancelled.                                                                   |
| `pick_folder`    | none                     | path or `null`    | Opens a folder dialog, for project mode.                                                                                                    |
| `pick_env_file`  | none                     | path or `null`    | Opens a file dialog for a `.env` file.                                                                                                      |
| `read_env_file`  | `path`                   | text              | Reads a `.env` file. Only files named `.env`, `.env.<something>` or `<something>.env` are read.                                             |

Dialogs open from the Rust side, so the window needs no dialog permission (`capabilities/main.json` grants no dialog or plugin permission; its only two, for the native menu and page zoom, are explained in the [security model](../architecture/security.md)).

### Packages, formatting and the managed Node.js

These are in [`tools.rs`](../../apps/desktop/src-tauri/src/tools.rs). Only one package change and only one install run at a time.

| Command           | Arguments                                             | Returns                                       | What it does                                                                                                                                                                                   |
| ----------------- | ----------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages`        | none                                                  | `InstalledPackage[]`                          | The packages in the app's package folder, with the range asked for and the version installed (ADR 0020).                                                                                       |
| `change_packages` | `action`, `names`, `runScripts`, `runtime`            | nothing                                       | Installs, updates or removes packages with the package manager of `runtime`, or another one found. Names that are not package names are refused.                                               |
| `search_packages` | `query`                                               | `PackageHit[]`                                | Up to ten packages on the npm registry matching `query`, with their latest version and description (ADR 0030). An empty or over-long query returns nothing without asking.                     |
| `format_code`     | `code`, `filename`, `options`, `folder`, `useProject` | text                                          | Formats with the project's Prettier or Biome when `folder` has one and `useProject` is on, else with the embedded dprint (ADR 0008).                                                           |
| `install_node`    | `progress: Channel<Progress>`                         | path                                          | Downloads Node.js LTS from nodejs.org, checks it against `SHASUMS256.txt`, and unpacks it into the data folder (ADR 0022).                                                                     |
| `cancel_install`  | none                                                  | nothing                                       | Cancels the running install; the partial download is deleted.                                                                                                                                  |
| `remove_managed`  | `path`                                                | nothing                                       | Deletes a Node.js the app installed. Any path outside its runtimes folder is refused.                                                                                                          |
| `project_runtime` | `folder`                                              | `[ProjectRuntime, Installed \| null] \| null` | What the project asks for (`.nvmrc`, `.node-version`, `.tool-versions`, `package.json` `volta` or `engines`) and the newest detected runtime that satisfies it. Null when it asks for nothing. |
| `open_link`       | `url`                                                 | nothing                                       | Opens a runtime's install page in the default browser. Only the three pages in `tools::INSTALL_PAGES` are accepted.                                                                            |

### Terminal

These are in [`terminal.rs`](../../apps/desktop/src-tauri/src/terminal.rs); the rules are in `jolt_core::terminal`. Each terminal is a shell in a pseudo-terminal (Unix pty or Windows ConPTY, through `portable-pty`).

| Command           | Arguments                                              | Returns   | What it does                                                                                                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `terminal_shells` | none                                                   | `Shell[]` | The shells found: on macOS and Linux, `/etc/shells` plus `$SHELL` (executable files only, one entry per real file); on Windows, PowerShell 7, Windows PowerShell, Command Prompt and Git Bash. The default (`$SHELL`, or PowerShell) comes first, then by name.     |
| `terminal_open`   | `spec: TerminalSpec`, `events: Channel<TerminalEvent>` | id        | Starts a shell and returns its id. `shell` must be a path `terminal_shells` lists, or empty for the default; `cwd` must be an existing folder, or null for the home folder. `cols` and `rows` are clamped to 1–1000. Output and then one `exit` stream on `events`. |
| `terminal_write`  | `id`, `data`                                           | nothing   | Sends typed or pasted text. It is queued for the shell, so it never waits.                                                                                                                                                                                          |
| `terminal_resize` | `id`, `cols`, `rows`                                   | nothing   | Sets the terminal's size in cells, clamped to 1–1000.                                                                                                                                                                                                               |
| `terminal_close`  | `id`                                                   | nothing   | Ends the shell: SIGHUP on Unix, as when a terminal window closes, or terminated on Windows. An unknown id is ignored.                                                                                                                                               |

`terminal_write` and `terminal_resize` reject an id that is not open with a message saying to open a new terminal. On macOS and Linux, `sh`-family shells and fish start as login shells (`-l`), so the user's `PATH` and prompt load even when the app was opened from the Dock. Every shell gets `TERM=xterm-256color` and `COLORTERM=truecolor`, and a UTF-8 `LANG` when neither `LANG` nor `LC_ALL` is set. Output is sent in events of up to about 64 KB, joining what arrives within 5 ms, and a UTF-8 character split between two reads is sent whole.

### Measurement mode

Only for `scripts/measure.mjs`, which starts the release app with `JOLT_MEASURE=<folder>` (ADR 0028). The app then keeps its data in that folder instead of the user's. The frontend calls these from `src/measure.ts` directly, not through the `Ipc` interface, because the browser preview never measures.

| Command          | Arguments                       | Returns              | What it does                                                                                                 |
| ---------------- | ------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `measuring`      | none                            | `boolean`            | Whether `JOLT_MEASURE` is set. The frontend asks once at start and loads `measure.ts` only if it is.         |
| `measure_report` | `line: string`, `done: boolean` | nothing, or an error | Prints `JOLT_MEASURE <line>` to stdout, and exits the app when `done`. Refused when measurement mode is off. |

Every command except `cancel_install`, `terminal_write` and `terminal_resize` runs off the main thread (`#[tauri::command(async)]`), so a slow runtime scan never freezes the window. `cancel_install` only sets a flag, so it runs at once. `terminal_write` and `terminal_resize` only queue the text or set the size, and they run on the main thread on purpose: commands there run in the order they were sent, so keystrokes cannot swap and the last size sent is the one that sticks.

### `RunSpec`

| Field                    | Meaning                                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tab`                    | The tab's id. Each tab has its own runner.                                                                                                                          |
| `code`                   | The code exactly as typed.                                                                                                                                          |
| `filename`               | Name in stacks, such as `scratch.ts`. Its extension picks TypeScript or JavaScript.                                                                                 |
| `folder`                 | Folder the code runs in; `null` means the home folder.                                                                                                              |
| `runtime`, `runtimePath` | Which detected runtime to use. Anything not in the `runtimes` list is refused.                                                                                      |
| `logpoints`              | Extra 1-based lines to report.                                                                                                                                      |
| `timeoutMs`              | Wall-clock limit; the run is stopped with reason `timeout` after it.                                                                                                |
| `loopCap`                | Values one line may report per run; the rest are counted.                                                                                                           |
| `env`                    | Environment variables as `[name, value]` pairs: the global ones, then the tab's `.env` file, then the tab's own, later ones winning. Debug output shows names only. |
| `permissions`            | Eight Deno permission toggles (`read`, `write`, `net`, `env`, `run`, `sys`, `ffi`, `import`), all true by default. Other runtimes ignore them (ADR 0024).           |
| `instrument`             | Whether lines report their values. False only for a benchmark, which times the code without Jolt's reporting (ADR 0025).                                            |

### `RunStart`

- `{ status: "started", runId, warnings, missingPackages }`: the run started. Every event carries `runId`. `warnings` are problems that do not stop the code, such as a `//?` on a line with nothing to report. `missingPackages` names imported packages that are not installed (ADR 0020).
- `{ status: "syntaxError", problems }`: nothing ran. Each problem has a message, line and column in the original code.

A rejected `run` (for example, the runtime was uninstalled) carries a message that says what to do next.

## Rules the frontend relies on

- **A new run replaces the old one.** `run` on a tab stops that tab's previous run first. Its late events still arrive on the old channel; the frontend drops them because each request has its own token and channel (`apps/desktop/src/state/run.ts`).
- **Lines are original lines.** Values, errors, console calls and stack frames are mapped back to the code as typed before they are sent.
- **The app cleans up.** Closing the window stops every runner and closes every terminal (`RunEvent::Exit`), and runners are killed with their whole process group (ADR 0016).
