//! JavaScript runtimes: what one looks like to Jolt, and the list Jolt knows.
//!
//! Why it exists: Node.js, Bun and Deno are first-class and interchangeable
//! (BUILD_BRIEF section 5.1). Each is one adapter implementing
//! [`RuntimeAdapter`]; adding a fourth runtime is one new file plus one line in
//! [`registry`]. Detection (finding installed copies) lives in `detect`.
//! Talks to: `detect` (which calls the adapters), the supervisor and the CLI
//! (which call [`RuntimeAdapter::run_command`]).

mod bun;
mod deno;
mod detect;
mod node;
mod project;

pub use detect::{DetectOptions, Installed, Support, detect, location_env, preferred};
pub use project::{ProjectRuntime, choose, project_runtime, satisfies};

use serde::{Deserialize, Serialize};
use std::fmt;
use std::path::{Path, PathBuf};
use std::process::Command;
use ts_rs::TS;

/// A runtime version, such as `22.12.0`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, TS)]
#[ts(export, export_to = "ipc.ts")]
pub struct Version {
    /// Major version.
    pub major: u32,
    /// Minor version.
    pub minor: u32,
    /// Patch version.
    pub patch: u32,
}

impl Version {
    /// Creates a version.
    pub const fn new(major: u32, minor: u32, patch: u32) -> Self {
        Version {
            major,
            minor,
            patch,
        }
    }

    /// Finds the first `X.Y.Z` (or `X.Y`) in text such as `v22.12.0` or
    /// `deno 2.1.4 (stable, release, aarch64-apple-darwin)`.
    pub fn find_in(text: &str) -> Option<Version> {
        text.split(|c: char| !(c.is_ascii_digit() || c == '.'))
            .filter_map(|word| {
                let mut parts = word.split('.').map(|p| p.parse::<u32>().ok());
                let major = parts.next()??;
                let minor = parts.next()??;
                let patch = parts.next().unwrap_or(Some(0))?;
                Some(Version::new(major, minor, patch))
            })
            .next()
    }
}

impl fmt::Display for Version {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}.{}.{}", self.major, self.minor, self.patch)
    }
}

/// What a runtime can do beyond running the harness.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Capabilities {
    /// The runtime has its own permission flags (Deno), shown as toggles (ADR 0024).
    pub permissions: bool,
}

/// What user code may do, for a runtime with its own permission flags (Deno,
/// BUILD_BRIEF section 3.3). Runtimes without such flags ignore it. Everything
/// is allowed by default (ADR 0013); each toggle can take one thing away (ADR 0024).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, TS)]
#[ts(export, export_to = "ipc.ts")]
pub struct Permissions {
    /// Read files.
    pub read: bool,
    /// Write files.
    pub write: bool,
    /// Make network requests and listen for them.
    pub net: bool,
    /// Read and set environment variables.
    pub env: bool,
    /// Start other programs.
    pub run: bool,
    /// Read system information, such as the host name.
    pub sys: bool,
    /// Load native libraries.
    pub ffi: bool,
    /// Import modules from the web.
    pub import: bool,
}

impl Permissions {
    /// Everything allowed: the default, and what runtimes without permission flags give.
    pub const ALL: Permissions = Permissions {
        read: true,
        write: true,
        net: true,
        env: true,
        run: true,
        sys: true,
        ffi: true,
        import: true,
    };
}

/// What one runner may do, ready for a runtime's own flags.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Grant {
    /// The toggles.
    pub permissions: Permissions,
    /// Folders Jolt must read to run the code at all (its run folder and
    /// packages, a project folder in project mode). They stay readable with `read` off.
    pub jolt_folders: Vec<PathBuf>,
}

impl Grant {
    /// Everything allowed.
    pub fn all() -> Grant {
        Grant {
            permissions: Permissions::ALL,
            jolt_folders: Vec::new(),
        }
    }
}

/// A place where an installer or version manager puts a runtime's executable.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum KnownLocation {
    /// A folder that holds the executable directly, such as `~/.bun/bin`.
    Dir {
        /// How the user installed it, shown to them: `bun installer`, `Homebrew`.
        how: &'static str,
        /// The folder.
        dir: PathBuf,
    },
    /// A folder with one sub-folder per installed version, such as nvm's
    /// `~/.nvm/versions/node`. The executable is at `<root>/<version>/<inner>/`.
    Versions {
        /// How the user installed it, shown to them: `nvm`, `fnm`.
        how: &'static str,
        /// The folder that holds the version folders.
        root: PathBuf,
        /// Path from a version folder to the folder holding the executable (may be empty).
        inner: PathBuf,
    },
}

/// The facts adapters need to list known locations. Detection fills it from
/// the real environment; tests fill it by hand.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocationEnv {
    /// `std::env::consts::OS` of the machine: `macos`, `linux`, `windows`.
    pub os: &'static str,
    /// The user's home folder.
    pub home: PathBuf,
    /// Environment variables that point at install folders, when set:
    /// `APPDATA`, `LOCALAPPDATA`, `ProgramFiles`, `ProgramData`, `XDG_DATA_HOME`,
    /// `NVM_DIR`, `FNM_DIR`, `VOLTA_HOME`, `ASDF_DATA_DIR`, `BUN_INSTALL`, `DENO_INSTALL`.
    pub vars: Vec<(String, PathBuf)>,
}

impl LocationEnv {
    /// The value of one of [`LocationEnv::vars`], if set.
    pub fn var(&self, name: &str) -> Option<&Path> {
        self.vars
            .iter()
            .find(|(n, _)| n == name)
            .map(|(_, p)| p.as_path())
    }
}

/// One JavaScript runtime. Implementations hold no state.
pub trait RuntimeAdapter: Send + Sync {
    /// Stable id used in settings, CLI flags and events: `node`, `bun`, `deno`.
    fn id(&self) -> &'static str;
    /// Name shown to people: `Node.js`, `Bun`, `Deno`.
    fn display_name(&self) -> &'static str;
    /// Executable file name without extension; detection adds `.exe` on Windows.
    fn executable(&self) -> &'static str;
    /// Oldest supported version (ADR 0009).
    fn minimum_version(&self) -> Version;
    /// Arguments that make the executable print its version.
    fn version_args(&self) -> &'static [&'static str];
    /// Reads the version from what `version_args` printed.
    fn parse_version(&self, output: &str) -> Option<Version>;
    /// Places installers and version managers put this runtime on `env.os`,
    /// most specific first. Folders that do not exist are fine; detection skips them.
    fn known_locations(&self, env: &LocationEnv) -> Vec<KnownLocation>;
    /// The command that starts the harness at `harness` with this runtime at
    /// `executable`, allowed what `grant` allows if the runtime has permission
    /// flags. The supervisor adds pipes, environment and process-group setup.
    fn run_command(&self, executable: &Path, harness: &Path, grant: &Grant) -> Command;
    /// What this runtime can do.
    fn capabilities(&self) -> Capabilities;
    /// The command that applies `request` to the app's package folder `folder`
    /// with this runtime's own package manager, found next to `executable`
    /// (ADR 0020). `None` when the runtime has none of its own; Deno then uses
    /// Node.js's npm or Bun.
    fn package_command(
        &self,
        _executable: &Path,
        _folder: &Path,
        _request: &PackageRequest,
    ) -> Option<Command> {
        None
    }
}

/// What to do to the app's package folder (ADR 0020).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub enum PackageAction {
    /// Add packages, or the latest version of ones already there.
    Install,
    /// Move packages to the newest version their range allows.
    Update,
    /// Take packages out.
    Remove,
}

/// A change to the app's package folder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackageRequest {
    /// What to do.
    pub action: PackageAction,
    /// Package names, such as `lodash` or `@scope/pkg`, optionally with `@version`.
    pub names: Vec<String>,
    /// Let packages run their install scripts. Off unless the user turns it on (section 4.4).
    pub run_scripts: bool,
}

/// Every runtime Jolt knows, in the order the UI lists them.
pub fn registry() -> &'static [&'static dyn RuntimeAdapter] {
    &[&node::Node, &bun::Bun, &deno::Deno]
}

/// The adapter with this id, if Jolt knows it.
pub fn adapter(id: &str) -> Option<&'static dyn RuntimeAdapter> {
    registry().iter().copied().find(|a| a.id() == id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_are_found_in_runtime_output() {
        assert_eq!(
            Version::find_in("v22.12.0\n"),
            Some(Version::new(22, 12, 0))
        );
        assert_eq!(Version::find_in("1.2.4"), Some(Version::new(1, 2, 4)));
        assert_eq!(
            Version::find_in("deno 2.1.4 (stable, release, aarch64-apple-darwin)\nv8 13.0"),
            Some(Version::new(2, 1, 4))
        );
        assert_eq!(Version::find_in("v23.1"), Some(Version::new(23, 1, 0)));
        assert_eq!(Version::find_in("no version here"), None);
        assert_eq!(Version::find_in("v22"), None);
    }

    #[test]
    fn versions_order_numerically() {
        assert!(Version::new(22, 12, 0) > Version::new(22, 9, 9));
        assert_eq!(Version::new(1, 2, 3).to_string(), "1.2.3");
    }

    #[test]
    fn location_env_finds_vars() {
        let env = LocationEnv {
            os: "linux",
            home: PathBuf::from("/home/a"),
            vars: vec![("NVM_DIR".into(), PathBuf::from("/opt/nvm"))],
        };
        assert_eq!(env.var("NVM_DIR"), Some(Path::new("/opt/nvm")));
        assert_eq!(env.var("FNM_DIR"), None);
    }
}
