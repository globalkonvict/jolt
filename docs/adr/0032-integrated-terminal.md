---
status: accepted
date: 2026-12-09
decision-makers: orchestrator
---

# 0032: A terminal in the bottom panel, on portable-pty and xterm.js

## Context and Problem Statement

The owner asked for a terminal tab beside Console, Inspector and Packages, with a choice of the shells installed, terminal settings and a shortcut that opens and closes it. A real terminal needs two things Jolt did not have: a pseudo-terminal, so that interactive programs (prompts, line editing, `vim`, colours) behave as in any terminal, and a terminal emulator in the window to draw what the shell writes.

## Decision Drivers

- Interactive programs must work, so plain pipes are not enough.
- No `unsafe` code of Jolt's own (AGENTS.md).
- The window may start only what the user can see in the list, and nothing reaches the network.
- The editor's shortcuts must not take the shell's keys, and the keyboard must never be trapped (WCAG 2.1.2).
- The initial-load budget (scripts/check-budgets.mjs) holds.

## Considered Options

- `portable-pty` in Rust and xterm.js in the window.
- Pipes to a shell (`std::process` with piped stdin and stdout) and a plain text view.
- Our own pseudo-terminal code (`openpty` and ConPTY) and xterm.js.

## Decision Outcome

Chosen option: `portable-pty` (MIT, from WezTerm) and `@xterm/xterm` with `@xterm/addon-fit` (MIT), because they are the established pair for this, work on macOS, Linux and Windows (ConPTY), and keep `unsafe` code out of Jolt.

Backend (`crates/jolt-core/src/terminal/`, commands in `apps/desktop/src-tauri/src/terminal.rs`):

- **Shells are an allow-list.** macOS and Linux read `/etc/shells` and `$SHELL`; Windows looks for PowerShell 7, Windows PowerShell, Command Prompt and Git Bash. The list is detected again on every `terminal_open`, and the requested path must equal one in it; an empty path means the user's own shell. The window passes no arguments. The working folder must be an existing absolute folder, or the home folder.
- **A login shell.** On macOS and Linux sh-family shells and fish start with `-l`, because an app opened from the Dock has a bare environment; this loads the user's PATH and prompt. Every shell gets `TERM=xterm-256color` and `COLORTERM=truecolor`, and a UTF-8 `LANG` when neither `LANG` nor `LC_ALL` is set.
- **Three threads per terminal.** A reader fills a bounded queue (16 reads of 16 KiB; when full, the shell's writes wait), a pump joins what arrives within 5 ms into one event of about 64 KiB at most and decodes UTF-8 without splitting a character, and a writer sends input in order. Writes and resizes run on Tauri's main thread because async commands can be reordered, which would swap keystrokes.
- **Exit and cleanup.** The pump sends `Exit` once, when output ends or when a 50 ms check finds the shell gone (ConPTY never ends the output). Closing sends SIGHUP on Unix, as closing a terminal window does, and ends the process on Windows; every terminal is closed when the app exits.

Window (`apps/desktop/src/terminal/`):

- **One terminal per window**, started the first time the Terminal tab shows, and kept running, with its scrollback, while the panel shows another tab or is collapsed. xterm.js and its CSS load on first use, outside the initial load.
- **The shell select** shows the shell in use; choosing another stores it in `terminal.shell` and starts it in place of the running one. A change made in Settings applies at the next start.
- **Keys belong to the shell.** Inside the terminal only `` Ctrl+` ``, `Mod-Shift-p` and, on macOS, Cmd shortcuts run as Jolt commands; on Windows and Linux Mod is Ctrl, and Ctrl+W, Ctrl+K or Ctrl+R are the shell's. Escape goes to the shell too (vim needs it). `` Ctrl+` `` toggles: it opens the terminal and focuses it, and from the terminal it collapses the panel and returns to the code; the toolbar says so.
- **Colours come from the theme.** The terminal's 16 colours are read from the theme's tokens (`--color-error` for red, `--syntax-string` for green and so on), so every theme, including user themes, gets a terminal palette with no new tokens; a unit test checks 3:1 contrast in every built-in theme.
- **The browser preview** cannot start a shell, so its terminal is a stand-in that says so, echoes typing and prints what the desktop app would run, without faking any output.

### Consequences

- Good, because interactive programs work, on every desktop platform, with no `unsafe` code of Jolt's own.
- Good, because the window can start only a listed shell, with no arguments, and the terminal makes no network request of its own.
- Good, because xterm.js (about 83 kB gzipped) loads only when the terminal is first opened.
- Bad, because the app grows by two dependencies and about ten crates.
- Bad, because there is no flow control: a program that writes faster than the window draws grows Tauri's channel queue. Fixing it needs the window to acknowledge what it drew, a contract change (`shortcut:` comment in `pump.rs`).
- Neutral: `nohup` and `disown` jobs survive closing the terminal, as in any terminal.

### Confirmation

- Rust: shell detection with injected inputs, the UTF-8 helper, spec checks, and real pseudo-terminal tests on Unix in `crates/jolt-core/tests/terminal.rs` (output, exit code, resize seen by `stty size`, refusals).
- Window: unit tests for the key rule, the token-to-colour mapping and its contrast, the shell list and the panel; `apps/desktop/e2e/terminal.spec.ts` in Chromium and WebKit against the preview stand-in (open with `` Ctrl+` ``, type, switch tabs and back, close, axe in both schemes).

## Pros and Cons of the Options

### portable-pty and xterm.js

- Good, because both are maintained, used widely, and cover ConPTY on Windows.
- Bad, because they are two new dependencies.

### Pipes and a text view

- Good, because no dependency is needed.
- Bad, because shells turn off prompts and line editing without a terminal, and full-screen programs do not work at all.

### Our own pseudo-terminal code

- Bad, because it needs `unsafe` system calls on Unix and the ConPTY API on Windows: more code to own than the problem warrants.

## More Information

Not verified on Windows or Linux yet: the Windows shell list is tested with faked inputs, and native menu accelerators on those platforms may see Ctrl shortcuts before the window does, which would take them from the shell. Both are follow-ups in `docs/ROADMAP.md`. Related: ADR 0016 (process supervision), ADR 0023 (commands and menus), ADR 0031 (themes).
