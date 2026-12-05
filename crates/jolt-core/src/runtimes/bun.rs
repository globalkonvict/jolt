//! The Bun adapter.
//!
//! Why it exists: Bun is a first-class runtime (BUILD_BRIEF section 5.1).
//! Talks to: `detect` (version check, known install folders) and the supervisor
//! (run command).

use super::detect::{asdf_and_mise, homebrew, scoop_shims};
use super::{
    Capabilities, Grant, KnownLocation, LocationEnv, PackageAction, PackageRequest, RuntimeAdapter,
    Version,
};
use std::path::Path;
use std::process::Command;

/// Bun.
pub struct Bun;

impl RuntimeAdapter for Bun {
    fn id(&self) -> &'static str {
        "bun"
    }
    fn display_name(&self) -> &'static str {
        "Bun"
    }
    fn executable(&self) -> &'static str {
        "bun"
    }
    fn minimum_version(&self) -> Version {
        Version::new(1, 2, 0)
    }
    fn version_args(&self) -> &'static [&'static str] {
        &["--version"]
    }
    fn parse_version(&self, output: &str) -> Option<Version> {
        // Bun prints only the version (`1.2.4`, or `1.2.4-canary.1+abc`): one word
        // that starts with a digit, so another program's version line is refused.
        let line = output.lines().next()?.trim();
        let one_word = !line.contains(char::is_whitespace);
        (one_word && line.starts_with(|c: char| c.is_ascii_digit()))
            .then(|| Version::find_in(line))?
    }

    fn known_locations(&self, env: &LocationEnv) -> Vec<KnownLocation> {
        let root = env
            .var("BUN_INSTALL")
            .map_or_else(|| env.home.join(".bun"), Path::to_path_buf);
        let mut v = vec![KnownLocation::Dir {
            how: "bun installer",
            dir: root.join("bin"),
        }];
        v.extend(homebrew(env));
        v.extend(scoop_shims(env));
        v.extend(asdf_and_mise(env, "bun", "bun"));
        v
    }

    fn run_command(&self, executable: &Path, harness: &Path, _grant: &Grant) -> Command {
        let mut cmd = Command::new(executable);
        cmd.arg(harness);
        cmd
    }

    fn capabilities(&self) -> Capabilities {
        Capabilities { permissions: false }
    }

    fn package_command(
        &self,
        executable: &Path,
        folder: &Path,
        request: &PackageRequest,
    ) -> Option<Command> {
        let verb = match request.action {
            PackageAction::Install => "add",
            PackageAction::Update => "update",
            PackageAction::Remove => "remove",
        };
        let mut cmd = Command::new(executable);
        cmd.arg(verb).arg("--cwd").arg(folder);
        if !request.run_scripts {
            cmd.arg("--ignore-scripts");
        }
        cmd.args(&request.names);
        Some(cmd)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env(os: &'static str, vars: &[(&str, &str)]) -> LocationEnv {
        LocationEnv {
            os,
            home: "/h".into(),
            vars: vars
                .iter()
                .map(|(n, v)| (n.to_string(), v.into()))
                .collect(),
        }
    }

    fn hows(env: &LocationEnv) -> Vec<&'static str> {
        Bun.known_locations(env)
            .into_iter()
            .map(|l| match l {
                KnownLocation::Dir { how, .. } | KnownLocation::Versions { how, .. } => how,
            })
            .collect()
    }

    #[test]
    fn identity_version_and_command() {
        assert_eq!(
            (Bun.id(), Bun.display_name(), Bun.executable()),
            ("bun", "Bun", "bun")
        );
        assert_eq!(Bun.parse_version("1.2.4\n"), Some(Version::new(1, 2, 4)));
        assert_eq!(
            Bun.parse_version("1.3.0-canary.12+abc\n"),
            Some(Version::new(1, 3, 0))
        );
        assert_eq!(
            Bun.parse_version("2025.12.1 macos-arm64 (2025-12-01)\n"),
            None
        );
        assert_eq!(Bun.parse_version("v22.12.0\n"), None);
        assert_eq!(Bun.minimum_version(), Version::new(1, 2, 0));
        assert!(!Bun.capabilities().permissions);
        let cmd = Bun.run_command(Path::new("/x/bun"), Path::new("/h.js"), &Grant::all());
        assert_eq!(cmd.get_program(), "/x/bun");
        assert_eq!(cmd.get_args().collect::<Vec<_>>(), ["/h.js"]);
    }

    #[test]
    fn locations_per_os() {
        let mac = Bun.known_locations(&env("macos", &[]));
        assert_eq!(
            mac[0],
            KnownLocation::Dir {
                how: "bun installer",
                dir: "/h/.bun/bin".into()
            }
        );
        assert_eq!(
            hows(&env("macos", &[])),
            ["bun installer", "Homebrew", "Homebrew", "asdf", "mise"]
        );
        assert_eq!(hows(&env("windows", &[])), ["bun installer", "Scoop"]);
        let over = Bun.known_locations(&env("linux", &[("BUN_INSTALL", "/opt/bun")]));
        assert_eq!(
            over[0],
            KnownLocation::Dir {
                how: "bun installer",
                dir: "/opt/bun/bin".into()
            }
        );
    }
}
