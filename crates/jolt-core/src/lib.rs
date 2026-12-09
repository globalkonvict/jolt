//! Jolt's engine room: everything except parsing code and drawing pixels.
//!
//! Why it exists: the desktop app and the `jolt` CLI must behave the same, so
//! the shared logic lives here, one module per concern (BUILD_BRIEF section 4.1).
//! Talks to: `jolt-transform` for the code it runs, child runtime processes,
//! and the file system. Used by `jolt-cli` and the Tauri shell.
#![deny(missing_docs)]

pub mod appdata;
pub mod format;
pub mod harness;
pub mod managed;
pub mod packages;
pub mod product;
pub mod protocol;
pub mod runtimes;
pub mod search;
pub mod session;
pub mod snippets;
pub mod spare;
pub mod stacks;
pub mod supervisor;
pub mod terminal;
