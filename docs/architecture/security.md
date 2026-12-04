# Security model of the desktop app

What the desktop app allows, and why (BUILD_BRIEF section 4.4).

## User code

Code you type runs in a child process of the Node.js, Bun or Deno already on your computer, with your own user's permissions, exactly as if you had run it in a terminal. Jolt does not sandbox it: it can read and write your files and use the network. The app shows results; it does not make code safe to run.

Each run happens in a fresh process (ADR 0013), started from a private folder under the system temporary folder, and the whole process group is killed when the run ends, is stopped or times out (ADR 0016).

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

[`capabilities/main.json`](../../apps/desktop/src-tauri/capabilities/main.json) grants the `main` window **no** Tauri plugin permissions: no file system, shell, HTTP, dialog or clipboard API. The window can call only the app's own five commands ([IPC reference](../reference/ipc.md)), and each of those only accepts runtimes that detection found.

| Command                       | Risk considered                                                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `runtimes`                    | Starts each found runtime once to read its version; no user input.                                                         |
| `run`                         | Runs code, which is the product. The runtime path must be one detection listed, so the window cannot start other programs. |
| `stop`, `expand`, `close_tab` | Act only on the tab's own runner.                                                                                          |

## Telemetry and network

The app makes no network calls of its own. Later milestones add downloads a person starts (a managed Node.js, packages); each will be listed here with its source and checksum.
