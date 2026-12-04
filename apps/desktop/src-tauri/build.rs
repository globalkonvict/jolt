//! Build script: lets Tauri read `tauri.conf.json` and the capability files.
//!
//! Why it exists: Tauri generates the app's configuration and permission
//! tables at compile time. Talks to: `tauri-build` only.

fn main() {
    tauri_build::build();
}
