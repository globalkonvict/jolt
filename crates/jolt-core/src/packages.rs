//! The app-managed package folder: where packages are installed, and which
//! imported packages are missing.
//!
//! Why it exists: bare imports must resolve on Node.js, Bun and Deno from one
//! folder Jolt owns, never a global install or the user's project (ADR 0020).
//! Talks to: the runtime adapters (`package_command`), `session` (missing
//! packages at run start) and the desktop app (the packages panel).

use crate::runtimes::{self, Installed, PackageRequest};
use serde::Serialize;
use std::collections::BTreeMap;
use std::fmt;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;
use ts_rs::TS;

const MINIMAL_PACKAGE_JSON: &str = "{\"name\":\"jolt-packages\",\"private\":true}\n";

/// The app-managed package folder, `<app data>/packages` (ADR 0020).
#[derive(Debug, Clone)]
pub struct PackageFolder {
    path: PathBuf,
}

/// One installed package.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct InstalledPackage {
    /// The package name, such as `lodash`.
    pub name: String,
    /// The range `package.json` asks for.
    pub wanted: String,
    /// The version found in `node_modules`, `None` if the folder is missing.
    pub version: Option<String>,
}

/// Why a package change did not happen.
#[derive(Debug, PartialEq, Eq)]
pub enum PackageError {
    /// Neither npm (next to a Node.js) nor Bun was found.
    NoPackageManager,
    /// A name that is not a package name, such as a flag or a path.
    InvalidName(String),
    /// The package manager could not be started.
    Start(String),
    /// The package manager ran and failed; the end of what it printed.
    Failed(String),
}

impl fmt::Display for PackageError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PackageError::NoPackageManager => write!(
                f,
                "Install Node.js or Bun, or let {} install Node.js, to add packages.",
                crate::product::product().name
            ),
            PackageError::InvalidName(name) => write!(
                f,
                "\"{name}\" is not a package name. Use a name from npm, such as lodash or @scope/name, optionally with @version."
            ),
            PackageError::Start(detail) => write!(
                f,
                "The package manager could not start: {detail}. Check that the runtime still runs from a terminal."
            ),
            PackageError::Failed(output) => write!(
                f,
                "The package manager failed. Check the name and your network connection, then try again. It said:\n{output}"
            ),
        }
    }
}

/// Whether `name` is a package name, optionally with `@version`: what npm and
/// Bun accept from a registry. Flags (`--global`), paths and URLs are refused,
/// so the webview cannot make the package manager do anything else.
pub fn valid_name(name: &str) -> bool {
    let (scope, rest) = match name.strip_prefix('@') {
        Some(scoped) => match scoped.split_once('/') {
            Some((scope, rest)) => (Some(scope), rest),
            None => return false,
        },
        None => (None, name),
    };
    let (package, version) = rest.split_once('@').unwrap_or((rest, ""));
    let part = |p: &str| {
        !p.is_empty()
            && !p.starts_with(['.', '-', '_'])
            && p.chars()
                .all(|c| c.is_ascii_alphanumeric() || "-._~".contains(c))
    };
    scope.is_none_or(part)
        && part(package)
        && version
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || ".-+^~<>=*|x ".contains(c))
        && !version.contains("  ")
}

impl std::error::Error for PackageError {}

impl PackageFolder {
    /// Creates the folder and a minimal `package.json` (`{"name":"jolt-packages","private":true}`) if missing.
    pub fn open(data_dir: &Path) -> io::Result<PackageFolder> {
        let path = data_dir.join("packages");
        std::fs::create_dir_all(&path)?;
        let manifest = path.join("package.json");
        if !manifest.exists() {
            std::fs::write(manifest, MINIMAL_PACKAGE_JSON)?;
        }
        Ok(PackageFolder { path })
    }

    /// The folder itself.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Installed packages: names from `package.json` dependencies, each with the
    /// version found in `node_modules/<name>/package.json` (None if missing).
    pub fn installed(&self) -> Vec<InstalledPackage> {
        let Some(manifest) = read_json(&self.path.join("package.json")) else {
            return Vec::new();
        };
        let wanted: BTreeMap<String, String> = manifest
            .get("dependencies")
            .and_then(|d| serde_json::from_value(d.clone()).ok())
            .unwrap_or_default();
        wanted
            .into_iter()
            .map(|(name, wanted)| {
                let version = read_json(
                    &self
                        .path
                        .join("node_modules")
                        .join(&name)
                        .join("package.json"),
                )
                .and_then(|m| m.get("version")?.as_str().map(str::to_string));
                InstalledPackage {
                    name,
                    wanted,
                    version,
                }
            })
            .collect()
    }

    /// The names in `names` found neither in this folder's `node_modules` nor,
    /// when given, in `<project>/node_modules`.
    pub fn missing(&self, names: &[String], project: Option<&Path>) -> Vec<String> {
        let has = |root: &Path, name: &str| root.join("node_modules").join(name).exists();
        names
            .iter()
            .filter(|n| !has(&self.path, n) && !project.is_some_and(|p| has(p, n)))
            .cloned()
            .collect()
    }

    /// Applies `request` with the package manager [`PackageFolder::command`]
    /// picks, waiting for it to finish. Every name is checked first.
    pub fn change(
        &self,
        active: &Installed,
        all: &[Installed],
        request: &PackageRequest,
    ) -> Result<(), PackageError> {
        if let Some(bad) = request.names.iter().find(|n| !valid_name(n)) {
            return Err(PackageError::InvalidName(bad.clone()));
        }
        let output = self
            .command(active, all, request)?
            .stdin(std::process::Stdio::null())
            .output()
            .map_err(|e| PackageError::Start(e.to_string()))?;
        if output.status.success() {
            return Ok(());
        }
        let text = String::from_utf8_lossy(if output.stderr.is_empty() {
            &output.stdout
        } else {
            &output.stderr
        })
        .into_owned();
        let lines: Vec<&str> = text.trim_end().lines().collect();
        Err(PackageError::Failed(
            lines[lines.len().saturating_sub(12)..].join("\n"),
        ))
    }

    /// The command for `request`, using `active`'s package manager, else another
    /// found runtime's (Deno: npm next to a found Node.js, else Bun). Never global.
    pub fn command(
        &self,
        active: &Installed,
        all: &[Installed],
        request: &PackageRequest,
    ) -> Result<Command, PackageError> {
        let others = ["node", "bun"]
            .into_iter()
            .filter_map(|id| runtimes::preferred(all, id));
        std::iter::once(active)
            .chain(others)
            .find_map(|r| runtimes::adapter(r.id)?.package_command(&r.path, &self.path, request))
            .ok_or(PackageError::NoPackageManager)
    }
}

fn read_json(path: &Path) -> Option<serde_json::Value> {
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

/// A folder inside `run_dir` with a `node_modules` link to `project`'s, so the
/// project's packages win over the app's without writing to the project (ADR 0020).
/// One folder per project, reused by every run of the session.
pub fn link_project(run_dir: &Path, project: &Path) -> io::Result<PathBuf> {
    let mut hasher = DefaultHasher::new();
    project.hash(&mut hasher);
    let folder = run_dir.join(format!("project-{:x}", hasher.finish()));
    let link = folder.join("node_modules");
    if !link.exists() {
        std::fs::create_dir_all(&folder)?;
        make_link(&project.join("node_modules"), &link)?;
    }
    Ok(folder)
}

#[cfg(unix)]
fn make_link(target: &Path, link: &Path) -> io::Result<()> {
    std::os::unix::fs::symlink(target, link)
}

// A junction needs no administrator rights, unlike a Windows symlink.
#[cfg(windows)]
fn make_link(target: &Path, link: &Path) -> io::Result<()> {
    use std::os::windows::process::CommandExt;
    // Quoted by hand: Rust quotes only paths with spaces, and cmd reads `&` or `|`
    // in a bare path (`C:\R&D\app`) as its own operators.
    let status = Command::new("cmd")
        .args(["/C", "mklink", "/J"])
        .raw_arg(format!("\"{}\"", link.display()))
        .raw_arg(format!("\"{}\"", target.display()))
        .output()?
        .status;
    if status.success() {
        Ok(())
    } else {
        Err(io::Error::other("mklink /J failed"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_registry_package_names_are_accepted() {
        for good in [
            "lodash",
            "@scope/pkg",
            "date-fns@3",
            "react@^19.1.0",
            "a.b_c~d",
            "x@>=1 <2",
        ] {
            assert!(valid_name(good), "{good}");
        }
        for bad in [
            "",
            "--global",
            "-g",
            "../evil",
            "/abs",
            "file:../x",
            "https://x",
            "@scope",
            "@/x",
            "a/b",
            ".hidden",
            "a b",
            "a@1;rm",
            "pkg@`x`",
            "@s/../x",
        ] {
            assert!(!valid_name(bad), "{bad}");
        }
    }

    #[test]
    fn bad_names_are_refused_before_anything_runs() {
        let data = std::env::temp_dir().join(format!("jolt-pkg-name-{}", std::process::id()));
        let folder = PackageFolder::open(&data).unwrap();
        let request = PackageRequest {
            action: crate::runtimes::PackageAction::Install,
            names: vec!["ok".into(), "--global".into()],
            run_scripts: false,
        };
        let fake = Installed {
            id: "node",
            name: "Node.js",
            version: crate::runtimes::Version::new(22, 12, 0),
            path: PathBuf::from("/nowhere/node"),
            found_by: "test".into(),
            support: crate::runtimes::Support::Supported,
        };
        let error = folder.change(&fake, &[], &request).unwrap_err();
        assert_eq!(error, PackageError::InvalidName("--global".into()));
        assert!(error.to_string().contains("is not a package name"));
        assert_eq!(
            folder.change(
                &fake,
                &[],
                &PackageRequest {
                    names: vec!["ok".into()],
                    ..request
                }
            ),
            Err(PackageError::NoPackageManager)
        );
        std::fs::remove_dir_all(data).unwrap();
    }

    #[test]
    fn open_writes_a_manifest_and_missing_checks_both_places() {
        let data = std::env::temp_dir().join(format!("jolt-pkg-unit-{}", std::process::id()));
        let folder = PackageFolder::open(&data).unwrap();
        assert!(folder.path().join("package.json").is_file());
        std::fs::create_dir_all(folder.path().join("node_modules/a")).unwrap();
        std::fs::create_dir_all(data.join("proj/node_modules/b")).unwrap();
        let names: Vec<String> = ["a", "b", "c"].map(String::from).to_vec();
        assert_eq!(folder.missing(&names, None), ["b", "c"]);
        assert_eq!(folder.missing(&names, Some(&data.join("proj"))), ["c"]);
        std::fs::remove_dir_all(data).unwrap();
    }
}
