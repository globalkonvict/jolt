# Security model of the desktop app

What the desktop app allows, and why (BUILD_BRIEF section 4.4).

## User code

Code you type runs in a child process of the Node.js, Bun or Deno already on your computer, with your own user's permissions, exactly as if you had run it in a terminal. Jolt does not sandbox it: it can read and write your files and use the network. The app shows results; it does not make code safe to run.

Each run happens in a fresh process (ADR 0013), started from a private run folder (in the desktop app, `<app data>/packages/.runs/`; for the `jolt` command, under the system temporary folder), and the whole process group is killed when the run ends, is stopped or times out (ADR 0016).

## The window

The window is a system webview (WKWebView on macOS, WebView2 on Windows, WebKitGTK on Linux) that loads only the files bundled into the app. It never loads a remote page.

### Content Security Policy

Set in [`tauri.conf.json`](../../apps/desktop/src-tauri/tauri.conf.json):

| Directive                                            | Value                       | Why                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default-src`                                        | `'self'`                    | Only bundled files.                                                                                                                                                                                                                    |
| `script-src`                                         | `'self'`                    | No inline or remote scripts. Results are rendered as text, never as HTML, so output from user code cannot run in the window.                                                                                                           |
| `style-src`                                          | `'self' 'unsafe-inline'`    | CodeMirror and React set element styles (line positions, editor themes). `dangerousDisableAssetCspModification: ["style-src"]` stops Tauri adding a nonce, which would make browsers ignore `'unsafe-inline'`. Styles cannot run code. |
| `font-src`                                           | `'self'`                    | Bundled fonts only (ADR 0018).                                                                                                                                                                                                         |
| `img-src`                                            | `'self' data:`              | Bundled images and the editor's inline icons.                                                                                                                                                                                          |
| `connect-src`                                        | `ipc: http://ipc.localhost` | Tauri's IPC transport; no other network access from the window.                                                                                                                                                                        |
| `object-src`, `frame-src`, `base-uri`, `form-action` | `'none'`                    | Nothing embedded, no forms, no base rewriting.                                                                                                                                                                                         |

### Capabilities

[`capabilities/main.json`](../../apps/desktop/src-tauri/capabilities/main.json) grants the `main` window two Tauri permissions. `core:menu:default` lets it build the native menu bar from its command list ([ADR 0023](../adr/0023-commands-and-menus.md)). `core:webview:allow-set-webview-zoom` lets Cmd or Ctrl with `-`, `=` and `0` zoom the whole window, so all text can be enlarged (WCAG 1.4.4); Tauri's `zoomHotkeysEnabled` window setting adds those keys, and the permission allows nothing but setting the zoom of the app's own window. It grants no plugin permissions: no file system, shell, HTTP, dialog or clipboard API. The window can call only the app's own commands ([IPC reference](../reference/ipc.md)). The `tauri-plugin-dialog` plugin is installed, but only the Rust side calls it, so the window cannot open dialogs by itself.

| Command                                                            | Risk considered                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runtimes`                                                         | Starts each found runtime once to read its version (`--version`). The window passes the runtime paths pinned in settings, which are started the same way, so a pinned path is trusted as much as `run` trusts it. Output that is not that runtime's version line is refused. |
| `run`                                                              | Runs code, which is the product. The runtime path must be one detection listed, so the window cannot start other programs.                                                                                                                                                   |
| `stop`, `expand`, `close_tab`                                      | Act only on the tab's own runner.                                                                                                                                                                                                                                            |
| `load_file`, `save_file`                                           | Only four fixed names in the data folder. Writes are atomic; `session.json`, `env.json` and `session.unreadable.json` (a session.json that could not be fully restored), which can hold environment values, are mode 0600.                                                   |
| `user_themes`                                                      | Reads only `.json` files of at most 256 KB in the themes folder, and `theme.json` one folder down.                                                                                                                                                                           |
| `theme_font`                                                       | Reads only `<folder>/<file>` one level down in the themes folder: a plain file, not a link, ending in `.woff2`, `.woff`, `.ttf` or `.otf`, at most 16 MB (ADR 0031). The window turns the bytes into a `FontFace`, so no URL is fetched and `font-src` stays `'self'`.       |
| `snippets`, `save_snippet`, `remove_snippet`                       | Plain file names with a code extension only, so no path can leave the snippets folder. The folder itself comes from settings: the window can already run any code as the user, so a folder check would add no protection.                                                    |
| `import_snippet`, `export_snippet`, `pick_folder`, `pick_env_file` | Each opens a native dialog; the person chooses the file or folder.                                                                                                                                                                                                           |
| `read_env_file`                                                    | Reads only files named like a `.env` file, so it cannot be used to read other files. Values are never logged.                                                                                                                                                                |
| `packages`, `change_packages`                                      | Names are checked against npm's name rules first, so a flag (`--global`), a path or a URL never reaches npm or Bun. Install scripts are off unless the user turns them on (`--ignore-scripts`).                                                                              |
| `search_packages`                                                  | Sends only the query, URL-encoded, to the fixed address `https://registry.npmjs.org/-/v1/search` over HTTPS, with no redirects and an 8-second limit. The answer is read as data and never run (ADR 0030).                                                                   |
| `format_code`                                                      | Runs the project's own formatter from its `node_modules` only when the user opened that folder and left "Use the project's formatter" on.                                                                                                                                    |
| `install_node`, `cancel_install`, `remove_managed`                 | Downloads only from `https://nodejs.org/dist/`, with no redirects, checks SHA-256 before unpacking, and deletes only folders inside the app's runtimes folder (ADR 0022).                                                                                                    |
| `project_runtime`                                                  | Reads only `.nvmrc`, `.node-version`, `.tool-versions` and `package.json` in the folder the user opened. Runs nothing.                                                                                                                                                       |
| `open_link`                                                        | Opens only the three runtime install pages listed in `tools::INSTALL_PAGES`; any other URL is refused, so the window cannot open arbitrary links or programs.                                                                                                                |

## Telemetry and network

The app makes no network calls of its own. A package search happens only while the user types in the packages panel, and two kinds of download happen only after a click, or for packages only, after the user turns on automatic installs:

- **Package search** (the packages panel's add field): after a pause in typing, the last name typed is sent to `https://registry.npmjs.org/-/v1/search`. Nothing else is sent: no account, key, or other code (ADR 0030).

- **Node.js for Jolt only** (onboarding, or Settings): `https://nodejs.org/dist/index.json`, `SHASUMS256.txt` and the archive for the host, over HTTPS with the operating system's certificates. The archive's SHA-256 must match before it is unpacked (ADR 0022).
- **Packages** (the packages panel, or a missing import): npm or Bun fetch from the registry they are configured for, preferring their offline cache (ADR 0020). An automatic install waits until the code has not changed for two seconds, so a half-typed import name is not installed.
