//! Tauri commands for the terminal panel: list shells, start one, type into
//! it, resize it, close it.
//!
//! Why it exists: the window cannot start processes. These commands stay thin:
//! the allow-list of shells, the checks and the pseudo-terminals live in
//! `jolt_core::terminal`, where they are tested without a window.
//! Talks to: the frontend (`apps/desktop/src/ipc/tauri.ts`) and the app's one
//! `Terminals`, which `main.rs` closes when the app exits. Command reference:
//! `docs/reference/ipc.md`.

use jolt_core::terminal::{Shell, TerminalEvent, TerminalSpec, Terminals, shells};
use tauri::State;
use tauri::ipc::Channel;

/// The shells the terminal panel can start, the user's own first.
#[tauri::command(async)]
pub fn terminal_shells() -> Vec<Shell> {
    shells()
}

/// Starts a shell, which must be one `terminal_shells` lists, and returns its id.
/// Its output and exit stream on `events`.
#[tauri::command(async)]
pub fn terminal_open(
    spec: TerminalSpec,
    events: Channel<TerminalEvent>,
    terminals: State<'_, Terminals>,
) -> Result<u32, String> {
    let sink = Box::new(move |event| {
        // The window may be closing; a lost event then has nobody to show it to.
        let _ = events.send(event);
    });
    terminals
        .open(&spec, &shells(), sink)
        .map_err(|e| e.to_string())
}

/// Sends typed or pasted text. On the main thread on purpose: commands there run
/// in the order they were sent, so keystrokes cannot swap. It only queues the
/// text, so it never waits on the shell.
#[tauri::command]
pub fn terminal_write(
    id: u32,
    data: String,
    terminals: State<'_, Terminals>,
) -> Result<(), String> {
    terminals.write(id, &data).map_err(|e| e.to_string())
}

/// Sets a terminal's size in cells. On the main thread for the same reason as
/// `terminal_write`: the last size sent must be the one that sticks.
#[tauri::command]
pub fn terminal_resize(
    id: u32,
    cols: u16,
    rows: u16,
    terminals: State<'_, Terminals>,
) -> Result<(), String> {
    terminals.resize(id, cols, rows).map_err(|e| e.to_string())
}

/// Ends a terminal's shell and what it started. An unknown id is ignored.
#[tauri::command(async)]
pub fn terminal_close(id: u32, terminals: State<'_, Terminals>) {
    terminals.close(id);
}
