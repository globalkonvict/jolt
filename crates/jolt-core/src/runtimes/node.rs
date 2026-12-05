//! The Node.js adapter.
//!
//! Why it exists: Node.js is a first-class runtime (BUILD_BRIEF section 5.1).
//! Talks to: `detect` (version check, known install folders) and the supervisor
//! (run command).

use super::detect::{asdf_and_mise, homebrew};
use super::{
    Capabilities, Grant, KnownLocation, LocationEnv, PackageAction, PackageRequest, RuntimeAdapter,
    Version,
};
use std::path::{Path, PathBuf};
use std::process::Command;

/// Node.js.
pub struct Node;

impl RuntimeAdapter for Node {
    fn id(&self) -> &'static str {
        "node"
    }
    fn display_name(&self) -> &'static str {
        "Node.js"
    }
    fn executable(&self) -> &'static str {
        "node"
    }
    fn minimum_version(&self) -> Version {
        Version::new(22, 12, 0)
    }
    fn version_args(&self) -> &'static [&'static str] {
        &["--version"]
    }
    fn parse_version(&self, output: &str) -> Option<Version> {
        // Node prints only `v22.12.0`. Requiring the `v` refuses another program's
        // number, such as a version manager's shim resolved to the manager itself.
        let rest = output.lines().next()?.trim().strip_prefix('v')?;
        rest.starts_with(|c: char| c.is_ascii_digit())
            .then(|| Version::find_in(rest))?
    }

    fn known_locations(&self, env: &LocationEnv) -> Vec<KnownLocation> {
        let home = &env.home;
        let var =
            |name: &str, default: PathBuf| env.var(name).map(Path::to_path_buf).unwrap_or(default);
        let mut v = Vec::new();
        let windows = env.os == "windows";
        if !windows {
            v.push(KnownLocation::Versions {
                how: "nvm",
                root: var("NVM_DIR", home.join(".nvm")).join("versions/node"),
                inner: "bin".into(),
            });
        }
        let mut fnm_roots = vec![match env.var("FNM_DIR") {
            Some(dir) => dir.to_path_buf(),
            None => var("XDG_DATA_HOME", home.join(".local/share")).join("fnm"),
        }];
        if env.os == "macos" {
            fnm_roots.push(home.join("Library/Application Support/fnm"));
        }
        for root in fnm_roots {
            v.push(KnownLocation::Versions {
                how: "fnm",
                root: root.join("node-versions"),
                inner: if windows {
                    "installation"
                } else {
                    "installation/bin"
                }
                .into(),
            });
        }
        v.push(KnownLocation::Dir {
            how: "Volta",
            dir: var("VOLTA_HOME", home.join(".volta")).join("bin"),
        });
        v.extend(asdf_and_mise(env, "nodejs", "node"));
        if !windows {
            v.push(KnownLocation::Versions {
                how: "n",
                root: "/usr/local/n/versions/node".into(),
                inner: "bin".into(),
            });
        }
        v.extend(homebrew(env));
        match env.os {
            "macos" => v.push(KnownLocation::Dir {
                how: "official installer",
                dir: "/usr/local/bin".into(),
            }),
            "windows" => {
                if let Some(dir) = env.var("ProgramFiles") {
                    v.push(KnownLocation::Dir {
                        how: "official installer",
                        dir: dir.join("nodejs"),
                    });
                }
                if let Some(dir) = env.var("APPDATA") {
                    v.push(KnownLocation::Versions {
                        how: "nvm-windows",
                        root: dir.join("nvm"),
                        inner: PathBuf::new(),
                    });
                }
                for dir in ["shims", "apps/nodejs/current", "apps/nodejs-lts/current"] {
                    v.push(KnownLocation::Dir {
                        how: "Scoop",
                        dir: home.join("scoop").join(dir),
                    });
                }
                if let Some(dir) = env.var("ProgramData") {
                    v.push(KnownLocation::Dir {
                        how: "Chocolatey",
                        dir: dir.join("chocolatey/bin"),
                    });
                }
            }
            _ => {}
        }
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

    // Runs npm's own script with this Node.js: the `npm` shell script needs
    // `node` on PATH, which desktop apps often lack.
    fn package_command(
        &self,
        executable: &Path,
        folder: &Path,
        request: &PackageRequest,
    ) -> Option<Command> {
        let real = executable.canonicalize().ok()?;
        let dir = real.parent()?;
        let npm_cli = if cfg!(windows) {
            dir.join("node_modules/npm/bin/npm-cli.js")
        } else {
            dir.join("../lib/node_modules/npm/bin/npm-cli.js")
        };
        if !npm_cli.is_file() {
            return None;
        }
        let verb = match request.action {
            PackageAction::Install => "install",
            PackageAction::Update => "update",
            PackageAction::Remove => "uninstall",
        };
        let mut cmd = Command::new(&real);
        cmd.arg(npm_cli).arg(verb).arg("--prefix").arg(folder);
        cmd.args(["--no-audit", "--no-fund", "--prefer-offline"]);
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

    fn dirs(env: &LocationEnv) -> Vec<(&'static str, PathBuf)> {
        Node.known_locations(env)
            .into_iter()
            .map(|l| match l {
                KnownLocation::Dir { how, dir } => (how, dir),
                KnownLocation::Versions { how, root, inner } => (how, root.join(inner)),
            })
            .collect()
    }

    #[test]
    fn identity_version_and_command() {
        assert_eq!(
            (Node.id(), Node.display_name(), Node.executable()),
            ("node", "Node.js", "node")
        );
        assert_eq!(
            Node.parse_version("v22.12.0\n"),
            Some(Version::new(22, 12, 0))
        );
        // A version manager's shim resolved to the manager prints the manager's version.
        assert_eq!(
            Node.parse_version("2025.12.1 macos-arm64 (2025-12-01)\n"),
            None
        );
        assert_eq!(Node.parse_version("deno 2.1.4\n"), None);
        assert_eq!(Node.minimum_version(), Version::new(22, 12, 0));
        assert!(!Node.capabilities().permissions);
        let cmd = Node.run_command(Path::new("/x/node"), Path::new("/h.js"), &Grant::all());
        assert_eq!(cmd.get_program(), "/x/node");
        assert_eq!(cmd.get_args().collect::<Vec<_>>(), ["/h.js"]);
    }

    #[test]
    fn macos_locations() {
        let d = dirs(&env("macos", &[]));
        assert!(d.contains(&("nvm", "/h/.nvm/versions/node/bin".into())));
        assert!(d.contains(&(
            "fnm",
            "/h/.local/share/fnm/node-versions/installation/bin".into()
        )));
        assert!(d.contains(&(
            "fnm",
            "/h/Library/Application Support/fnm/node-versions/installation/bin".into()
        )));
        assert!(d.contains(&("Volta", "/h/.volta/bin".into())));
        assert!(d.contains(&("Homebrew", "/opt/homebrew/bin".into())));
        assert!(d.contains(&("official installer", "/usr/local/bin".into())));
        assert!(!d.iter().any(|(how, _)| *how == "Scoop"));
    }

    #[test]
    fn linux_locations_honour_overrides() {
        let d = dirs(&env(
            "linux",
            &[("NVM_DIR", "/opt/nvm"), ("FNM_DIR", "/opt/fnm")],
        ));
        assert!(d.contains(&("nvm", "/opt/nvm/versions/node/bin".into())));
        assert!(d.contains(&("fnm", "/opt/fnm/node-versions/installation/bin".into())));
        assert!(d.contains(&("Homebrew", "/home/linuxbrew/.linuxbrew/bin".into())));
        assert!(d.contains(&("asdf", "/h/.asdf/installs/nodejs/bin".into())));
        assert!(d.contains(&("mise", "/h/.local/share/mise/installs/node/bin".into())));
    }

    #[test]
    fn windows_locations() {
        let d = dirs(&env(
            "windows",
            &[
                ("ProgramFiles", "C:/PF"),
                ("APPDATA", "C:/AD"),
                ("ProgramData", "C:/PD"),
            ],
        ));
        assert!(d.contains(&("official installer", "C:/PF/nodejs".into())));
        assert!(d.contains(&("nvm-windows", "C:/AD/nvm".into())));
        assert!(d.contains(&("Scoop", "/h/scoop/apps/nodejs-lts/current".into())));
        assert!(d.contains(&("Chocolatey", "C:/PD/chocolatey/bin".into())));
        assert!(!d.iter().any(|(how, _)| *how == "nvm"));
    }
}
