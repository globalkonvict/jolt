//! The harness files, embedded in the binary, and the private folder runs use.
//!
//! Why it exists: Jolt ships no JavaScript files next to its binary; the
//! harness (`packages/harness`) is compiled in and written to a private
//! temporary folder, together with each run's instrumented module (ADR 0013).
//! Jolt never writes into the user's own folders.
//! Talks to: the file system; the supervisor starts runtimes on `harness()`.

use crate::protocol::new_nonce;
use std::io;
use std::path::{Path, PathBuf};

/// `packages/harness/harness.mjs`, the program each runner starts.
pub const HARNESS_JS: &str = include_str!("../../../packages/harness/harness.mjs");
/// `packages/harness/preview.mjs`, imported by the harness.
pub const PREVIEW_JS: &str = include_str!("../../../packages/harness/preview.mjs");
/// `packages/harness/response.mjs`, imported by the harness and `preview.mjs`.
pub const RESPONSE_JS: &str = include_str!("../../../packages/harness/response.mjs");
/// `packages/harness/bench.mjs`, benchmark mode's measuring loop, imported by the harness.
pub const BENCH_JS: &str = include_str!("../../../packages/harness/bench.mjs");

/// A private temporary folder holding the harness and run modules. Removed when dropped.
#[derive(Debug)]
pub struct RunDir {
    path: PathBuf,
}

impl RunDir {
    /// Creates a new folder under the system temporary folder, readable only by
    /// the user on Linux and macOS, and writes the harness into it.
    pub fn create() -> io::Result<RunDir> {
        RunDir::create_in(&std::env::temp_dir())
    }

    /// Like [`RunDir::create`], inside `parent` (made if missing). The app uses
    /// `<package folder>/.runs` so runs find packages by walking up (ADR 0020).
    pub fn create_in(parent: &Path) -> io::Result<RunDir> {
        std::fs::create_dir_all(parent)?;
        let path = parent.join(format!(
            "jolt-{}-{}",
            std::process::id(),
            &new_nonce()[..12]
        ));
        let mut builder = std::fs::DirBuilder::new();
        #[cfg(unix)]
        std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
        builder.create(&path)?;
        let dir = RunDir { path };
        std::fs::write(dir.harness(), HARNESS_JS)?;
        std::fs::write(dir.path.join("preview.mjs"), PREVIEW_JS)?;
        std::fs::write(dir.path.join("response.mjs"), RESPONSE_JS)?;
        std::fs::write(dir.path.join("bench.mjs"), BENCH_JS)?;
        Ok(dir)
    }

    /// The folder.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The harness entry file to start runtimes on.
    pub fn harness(&self) -> PathBuf {
        self.path.join("harness.mjs")
    }

    /// Writes one run's instrumented module and returns its path.
    pub fn write_module(&self, run_id: u32, code: &str) -> io::Result<PathBuf> {
        self.write_module_in(&self.path, run_id, code)
    }

    /// Like [`RunDir::write_module`], into `folder` (a project's link folder).
    pub fn write_module_in(&self, folder: &Path, run_id: u32, code: &str) -> io::Result<PathBuf> {
        let path = folder.join(format!("run-{run_id}.mjs"));
        std::fs::write(&path, code)?;
        Ok(path)
    }
}

impl Drop for RunDir {
    fn drop(&mut self) {
        // Best effort: a runner that is still being killed may hold a file open on Windows.
        let _ = std::fs::remove_dir_all(&self.path);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn run_dirs_hold_the_harness_and_are_removed_on_drop() {
        let dir = RunDir::create().unwrap();
        let path = dir.path().to_path_buf();
        assert!(
            std::fs::read_to_string(dir.harness())
                .unwrap()
                .contains("JOLT_FRAME_NONCE")
        );
        assert!(path.join("preview.mjs").is_file());
        assert!(path.join("response.mjs").is_file());
        assert!(path.join("bench.mjs").is_file());
        let module = dir.write_module(3, "export {};").unwrap();
        assert_eq!(module.file_name().unwrap(), "run-3.mjs");
        assert_ne!(RunDir::create().unwrap().path(), path);
        drop(dir);
        assert!(!path.exists());
    }
}
