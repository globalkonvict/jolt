//! The terminal panel's contract: the shells it can start, how to start one,
//! and what a running terminal sends to the window.
//!
//! Why it exists: the bottom panel has a terminal (ADR 0032). These types are
//! shared by the Tauri commands and, through generated TypeScript (ADR 0015),
//! the frontend, so both sides agree on one shape.
//! The shells come from `shells` (what is installed) and run in `sessions`
//! (one pseudo-terminal each); `pump` moves their bytes.
//! Talks to: the file system and environment (to find shells), the shells
//! themselves through `portable-pty`, and the Tauri commands in
//! `apps/desktop/src-tauri/src/terminal.rs`.

mod pump;
mod sessions;
mod shells;

pub use sessions::{TerminalError, TerminalSink, Terminals};
pub use shells::shells;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// A shell the terminal panel can start.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct Shell {
    /// The name to show, such as `zsh` or `PowerShell`.
    pub name: String,
    /// The executable's absolute path; this is what the settings store.
    pub path: String,
    /// Whether it is the user's own shell (`$SHELL`, or the system's on Windows).
    pub default: bool,
}

/// How to start a terminal.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct TerminalSpec {
    /// The path of one of the detected shells; empty for the default shell.
    pub shell: String,
    /// The folder to start in; the home folder when null.
    pub cwd: Option<String>,
    /// Width in character cells.
    pub cols: u16,
    /// Height in character cells.
    pub rows: u16,
}

/// What a running terminal sends to the window.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub enum TerminalEvent {
    /// Text the shell wrote. A character split between two reads is sent whole, in the later one.
    Output {
        /// The text, with the shell's escape sequences for the terminal to draw.
        data: String,
    },
    /// The shell has exited; nothing more comes from this terminal.
    Exit {
        /// Its exit code, when it had one.
        code: Option<i32>,
    },
}
