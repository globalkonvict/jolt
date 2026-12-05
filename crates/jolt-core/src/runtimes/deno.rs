//! The Deno adapter.
//!
//! Why it exists: Deno is a first-class runtime (BUILD_BRIEF section 5.1) and
//! the only one with its own permission flags.
//! Talks to: `detect` (version check, known install folders) and the supervisor
//! (run command).

use super::detect::{asdf_and_mise, homebrew, scoop_shims};
use super::{
    Capabilities, Grant, KnownLocation, LocationEnv, Permissions, RuntimeAdapter, Version,
};
use crate::protocol::NONCE_ENV;
use std::ffi::OsString;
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
        // Output is `deno 2.1.4 (...)` then `v8 ...` then `typescript ...`. Only a
        // first line that names Deno counts, so another program's version is refused.
        Version::find_in(output.lines().next()?.strip_prefix("deno ")?)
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

    fn run_command(&self, executable: &Path, harness: &Path, grant: &Grant) -> Command {
        // ADR 0013: user code is the user's own, so permissions are open by
        // default; ADR 0024: each can be turned off. Never prompt: no one could answer.
        let mut cmd = Command::new(executable);
        cmd.arg("run");
        if grant.permissions == Permissions::ALL {
            cmd.arg("--allow-all");
        } else {
            cmd.args(flags(grant, harness));
        }
        cmd.arg("--no-prompt").arg(harness);
        cmd
    }

    fn capabilities(&self) -> Capabilities {
        Capabilities { permissions: true }
    }
}

/// Hosts Deno imports from even without `--allow-import`: the flag's default
/// value in `deno run --help` (Deno 2.9). A bare `--deny-import` does not refuse them.
const DEFAULT_IMPORT_HOSTS: &str = "deno.land:443,jsr.io:443,esm.sh:443,raw.esm.sh:443,\
cdn.jsdelivr.net:443,raw.githubusercontent.com:443,gist.githubusercontent.com:443";

/// Deno's `--allow-*` flags for a grant that is not everything.
fn flags(grant: &Grant, harness: &Path) -> Vec<OsString> {
    let p = grant.permissions;
    let mut flags: Vec<OsString> = [
        (p.write, "--allow-write"),
        (p.net, "--allow-net"),
        (p.run, "--allow-run"),
        (p.sys, "--allow-sys"),
        (p.ffi, "--allow-ffi"),
        (p.import, "--allow-import"),
    ]
    .into_iter()
    .filter(|(on, _)| *on)
    .map(|(_, flag)| flag.into())
    .collect();
    if !p.import {
        flags.push(format!("--deny-import={DEFAULT_IMPORT_HOSTS}").into());
    }
    if p.read {
        flags.push("--allow-read".into());
    } else {
        // The harness imports the run's module from its own folder, and the
        // module imports packages: Jolt's folders stay readable.
        // shortcut: Deno separates list items with commas, so a folder whose
        // path has a comma is cut in two; fine until someone reports one.
        let mut list = OsString::from("--allow-read=");
        list.push(harness.parent().unwrap_or(harness));
        for folder in &grant.jolt_folders {
            list.push(",");
            list.push(folder);
        }
        flags.push(list);
    }
    // The harness reads and removes its framing nonce (ADR 0007) before user code runs.
    flags.push(if p.env {
        "--allow-env".into()
    } else {
        format!("--allow-env={NONCE_ENV}").into()
    });
    flags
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
        assert_eq!(
            Deno.parse_version("2025.12.1 macos-arm64 (2025-12-01)\n"),
            None
        );
        assert_eq!(Deno.minimum_version(), Version::new(2, 0, 0));
        assert!(Deno.capabilities().permissions);
        let cmd = Deno.run_command(Path::new("/x/deno"), Path::new("/h.js"), &Grant::all());
        assert_eq!(cmd.get_program(), "/x/deno");
        assert_eq!(
            cmd.get_args().collect::<Vec<_>>(),
            ["run", "--allow-all", "--no-prompt", "/h.js"]
        );
    }

    #[test]
    fn each_permission_can_be_taken_away_but_jolt_folders_stay_readable() {
        let grant = Grant {
            permissions: Permissions {
                read: false,
                env: false,
                net: false,
                ..Permissions::ALL
            },
            jolt_folders: vec!["/pkgs".into(), "/proj".into()],
        };
        let cmd = Deno.run_command(Path::new("/x/deno"), Path::new("/run/h.js"), &grant);
        assert_eq!(
            cmd.get_args().collect::<Vec<_>>(),
            [
                "run",
                "--allow-write",
                "--allow-run",
                "--allow-sys",
                "--allow-ffi",
                "--allow-import",
                "--allow-read=/run,/pkgs,/proj",
                "--allow-env=JOLT_FRAME_NONCE",
                "--no-prompt",
                "/run/h.js"
            ]
        );
        let open = Grant {
            permissions: Permissions {
                ffi: false,
                ..Permissions::ALL
            },
            jolt_folders: vec![],
        };
        let args = Deno.run_command(Path::new("/x/deno"), Path::new("/h.js"), &open);
        assert!(args.get_args().any(|a| a == "--allow-read"));
        assert!(args.get_args().any(|a| a == "--allow-env"));
        assert!(!args.get_args().any(|a| a == "--allow-ffi"));
        assert!(
            !args
                .get_args()
                .any(|a| a.to_string_lossy().contains("deny-import"))
        );
        // Without the import permission, Deno's default hosts are refused too.
        let no_import = Grant {
            permissions: Permissions {
                import: false,
                ..Permissions::ALL
            },
            jolt_folders: vec![],
        };
        let args = Deno.run_command(Path::new("/x/deno"), Path::new("/h.js"), &no_import);
        let deny = args
            .get_args()
            .find(|a| a.to_string_lossy().starts_with("--deny-import="))
            .map(|a| a.to_string_lossy().into_owned());
        assert!(
            deny.is_some_and(|d| d.contains("esm.sh:443") && d.contains("jsr.io:443")),
            "{args:?}"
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
