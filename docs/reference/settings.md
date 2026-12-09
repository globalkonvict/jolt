# Settings

<!-- Generated from apps/desktop/src/settings/registry.ts by `pnpm reference` in apps/desktop. Do not edit by hand. -->

Settings are kept in `settings.json` in the app data folder (the settings page shows its path). The file holds only values that differ from the default, so it stays short and can be edited by hand. A value that is not valid is replaced by its default and named in the status line; keys the app does not know are kept as they are (ADR 0021).

```json
{
  "editor.fontSize": 16,
  "run.mode": "manual"
}
```

## Editor

| Key                   | Value                  | Default | What it does                                                                                                                                                        |
| --------------------- | ---------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `editor.fontFamily`   | text                   | `""`    | Code font. The name of a font installed on this computer. Leave empty for the bundled Atkinson Hyperlegible Mono.                                                   |
| `editor.fontSize`     | whole number, 10 to 28 | `14`    | Code font size. In pixels. Lines grow with the text, so results stay beside their line.                                                                             |
| `editor.tabWidth`     | whole number, 1 to 8   | `2`     | Tab width. Spaces per indent level in the editor.                                                                                                                   |
| `editor.lineNumbers`  | `true` or `false`      | `true`  | Show line numbers                                                                                                                                                   |
| `editor.wordWrap`     | `true` or `false`      | `false` | Wrap long lines                                                                                                                                                     |
| `editor.autocomplete` | `true` or `false`      | `true`  | Suggest completions. While you type, suggest names from the code, keywords, snippets and JavaScript globals. Enter accepts a suggestion and Escape closes the list. |
| `editor.ligatures`    | `true` or `false`      | `true`  | Font ligatures. Join character pairs such as => and !== into one symbol, when the code font has ligatures. JetBrains Mono, used by some themes, does.               |
| `editor.vim`          | `true` or `false`      | `false` | Vim keys. Edit with Vim keys. Run, Stop and the other shortcuts still work.                                                                                         |

## Running code

| Key              | Value                       | Default  | What it does                                                                                                                           |
| ---------------- | --------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `run.mode`       | `"live"`, `"manual"`        | `"live"` | When code runs. Live runs shortly after you stop typing. Manual waits for Run.                                                         |
| `run.debounceMs` | whole number, 0 to 5000     | `300`    | Pause before a live run. Milliseconds after the last keystroke.                                                                        |
| `run.timeoutMs`  | whole number, 500 to 600000 | `5000`   | Time limit per run. Milliseconds. Code that has not finished by then is stopped. Timers it leaves running carry on until the next run. |
| `run.loopCap`    | whole number, 1 to 10000    | `100`    | Values shown per line. How many values one line may show in a run, such as inside a loop. The rest are counted.                        |

## Formatting

| Key                          | Value                   | Default | What it does                                                                                                                                         |
| ---------------------------- | ----------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format.onSave`              | `true` or `false`       | `false` | Format on save. Format the tab each time you press Save: Cmd+S on macOS, Ctrl+S elsewhere.                                                           |
| `format.useProjectFormatter` | `true` or `false`       | `true`  | Use the project's formatter. In project mode, use its Prettier or Biome when it has a config and the tool installed. These settings apply otherwise. |
| `format.indentWidth`         | whole number, 1 to 8    | `2`     | Indent width. Spaces per indent level.                                                                                                               |
| `format.useTabs`             | `true` or `false`       | `false` | Indent with tabs                                                                                                                                     |
| `format.lineWidth`           | whole number, 40 to 200 | `100`   | Line width. Longer lines are wrapped where possible.                                                                                                 |
| `format.semicolons`          | `true` or `false`       | `true`  | Semicolons at line ends                                                                                                                              |
| `format.singleQuotes`        | `true` or `false`       | `true`  | Single quotes for strings                                                                                                                            |

## Appearance

| Key                | Value                  | Default    | What it does                                                                                                                         |
| ------------------ | ---------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `appearance.theme` | text                   | `"system"` | Theme. Add your own: drop a Jolt or VS Code colour theme (.json) into the themes folder, then reload themes.                         |
| `appearance.glow`  | whole number, 0 to 100 | `100`      | Glow brightness. How brightly code glows in themes with a neon glow, in percent. 100 is the theme as designed; 0 turns the glow off. |

## Runtimes

| Key                   | Value                                 | Default  | What it does                                                                                                        |
| --------------------- | ------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `runtimes.preferred`  | `"auto"`, `"node"`, `"bun"`, `"deno"` | `"auto"` | Runtime for new tabs. Each tab can still use any runtime.                                                           |
| `runtimes.nodePath`   | text                                  | `""`     | Node.js executable. A full path to use before any other Node.js. Leave empty to find it.                            |
| `runtimes.bunPath`    | text                                  | `""`     | Bun executable. A full path to use before any other Bun. Leave empty to find it.                                    |
| `runtimes.denoPath`   | text                                  | `""`     | Deno executable. A full path to use before any other Deno. Leave empty to find it.                                  |
| `runtimes.denoRead`   | `true` or `false`                     | `true`   | Deno may read files. Jolt’s own folders, and the project folder in project mode, stay readable so the code can run. |
| `runtimes.denoWrite`  | `true` or `false`                     | `true`   | Deno may write files                                                                                                |
| `runtimes.denoNet`    | `true` or `false`                     | `true`   | Deno may use the network                                                                                            |
| `runtimes.denoEnv`    | `true` or `false`                     | `true`   | Deno may read environment variables. Including the ones you set in Jolt.                                            |
| `runtimes.denoRun`    | `true` or `false`                     | `true`   | Deno may start other programs                                                                                       |
| `runtimes.denoSys`    | `true` or `false`                     | `true`   | Deno may read system information. Such as the host name and free memory.                                            |
| `runtimes.denoFfi`    | `true` or `false`                     | `true`   | Deno may load native libraries                                                                                      |
| `runtimes.denoImport` | `true` or `false`                     | `true`   | Deno may import modules from the web                                                                                |

Deno permissions: Each switch turned off makes that action fail with a NotCapable error instead of asking. Node.js and Bun have no such switches.

## Packages

| Key                    | Value             | Default | What it does                                                                                                                                       |
| ---------------------- | ----------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages.autoInstall` | `true` or `false` | `false` | Install missing packages automatically. Once the code has not changed for two seconds. Otherwise you are asked first.                              |
| `packages.runScripts`  | `true` or `false` | `false` | Let packages run install scripts. Install scripts run with your permissions and can do anything you can. Leave this off unless a package needs it. |

## Terminal

| Key                     | Value                             | Default    | What it does                                                                                                              |
| ----------------------- | --------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| `terminal.shell`        | text                              | `""`       | Shell. The shell the terminal starts. A change applies the next time it starts; Restart in the terminal starts it now.    |
| `terminal.fontSize`     | whole number, 10 to 28            | `13`       | Terminal font size. In pixels.                                                                                            |
| `terminal.cursorStyle`  | `"block"`, `"bar"`, `"underline"` | `"block"`  | Terminal cursor shape                                                                                                     |
| `terminal.cursorBlink`  | `true` or `false`                 | `false`    | Blinking terminal cursor. Off by default: a still cursor is calmer and easier on anyone who finds motion distracting.     |
| `terminal.scrollback`   | whole number, 1000 to 50000       | `5000`     | Terminal lines kept. How many lines of past output you can scroll back to.                                                |
| `terminal.cwd`          | `"folder"`, `"home"`              | `"folder"` | Terminal starts in. Where a new shell starts. A tab without a project folder starts it in your home folder.               |
| `terminal.screenReader` | `true` or `false`                 | `false`    | Terminal screen reader support. Lets a screen reader read the terminal’s output as it arrives. Turn it on if you use one. |

## Advanced

| Key                       | Value | Default | What it does                                                                        |
| ------------------------- | ----- | ------- | ----------------------------------------------------------------------------------- |
| `advanced.snippetsFolder` | text  | `""`    | Snippets folder. A folder you can see and keep in git. Leave empty for the default. |
