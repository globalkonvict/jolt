//! The Deno adapter.
//!
//! Why it exists: Deno is a first-class runtime (BUILD_BRIEF section 5.1) and
//! the only one with its own permission flags.
//! Talks to: `detect` (version check, known install folders) and the supervisor
//! (run command).

use super::detect::{asdf_and_mise, homebrew, scoop_shims};
use super::{Capabilities, KnownLocation, LocationEnv, RuntimeAdapter, Version};
use std::path::Path;
use std::process::Command;

/// Deno.
pub struct Deno;

impl RuntimeAdapter for Deno {
    fn id(&self) -> &'static str {
        "deno"
    }
    fn display_name(&self) -> &'static str {
        "Deno"
    }
    fn executable(&self) -> &'static str {
        "deno"
    }
    fn minimum_version(&self) -> Version {
        Version::new(2, 0, 0)
    }
    fn version_args(&self) -> &'static [&'static str] {
        &["--version"]
    }
    fn parse_version(&self, output: &str) -> Option<Version> {
        // Output is `deno 2.1.4 (...)` then `v8 ...` then `typescript ...`: the first match is Deno's.
        Version::find_in(output)
    }

    fn known_locations(&self, env: &LocationEnv) -> Vec<KnownLocation> {
        let root = env
            .var("DENO_INSTALL")
            .map_or_else(|| env.home.join(".deno"), Path::to_path_buf);
        let mut v = vec![KnownLocation::Dir {
            how: "deno installer",
            dir: root.join("bin"),
        }];
        v.extend(homebrew(env));
        v.extend(scoop_shims(env));
        if let Some(dir) = env.var("ProgramData").filter(|_| env.os == "windows") {
            v.push(KnownLocation::Dir {
                how: "Chocolatey",
                dir: dir.join("chocolatey/bin"),
            });
        }
        v.extend(asdf_and_mise(env, "deno", "deno"));
        v
    }

    fn run_command(&self, executable: &Path, harness: &Path) -> Command {
        // ADR 0013: user code is the user's own, so permissions are open and never prompt.
        let mut cmd = Command::new(executable);
        cmd.args(["run", "--allow-all", "--no-prompt"]).arg(harness);
        cmd
    }

    fn capabilities(&self) -> Capabilities {
        Capabilities { permissions: true }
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
        Deno.known_locations(env)
            .into_iter()
            .map(|l| match l {
                KnownLocation::Dir { how, .. } | KnownLocation::Versions { how, .. } => how,
            })
            .collect()
    }

    #[test]
    fn identity_version_and_command() {
        assert_eq!(
            (Deno.id(), Deno.display_name(), Deno.executable()),
            ("deno", "Deno", "deno")
        );
        let out = "deno 2.1.4 (stable, release, aarch64-apple-darwin)\nv8 13.0.245.12-rusty\ntypescript 5.6.2\n";
        assert_eq!(Deno.parse_version(out), Some(Version::new(2, 1, 4)));
        assert_eq!(Deno.minimum_version(), Version::new(2, 0, 0));
        assert!(Deno.capabilities().permissions);
        let cmd = Deno.run_command(Path::new("/x/deno"), Path::new("/h.js"));
        assert_eq!(cmd.get_program(), "/x/deno");
        assert_eq!(
            cmd.get_args().collect::<Vec<_>>(),
            ["run", "--allow-all", "--no-prompt", "/h.js"]
        );
    }

    #[test]
    fn locations_per_os() {
        assert_eq!(
            hows(&env("linux", &[])),
            ["deno installer", "Homebrew", "asdf", "mise"]
        );
        assert_eq!(
            hows(&env("windows", &[("ProgramData", "C:/PD")])),
            ["deno installer", "Scoop", "Chocolatey"]
        );
        let over = Deno.known_locations(&env("macos", &[("DENO_INSTALL", "/opt/deno")]));
        assert_eq!(
            over[0],
            KnownLocation::Dir {
                how: "deno installer",
                dir: "/opt/deno/bin".into()
            }
        );
    }
}
