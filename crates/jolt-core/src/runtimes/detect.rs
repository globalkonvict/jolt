//! Finds the Node.js, Bun and Deno copies installed on this machine.
//!
//! Why it exists: Jolt runs code in the user's own runtimes (ADR 0009), so it
//! must find them, prove they work, and say which are too old.
//! Talks to: the adapters in `registry()` (what to look for and where), the file
//! system, and the runtime executables themselves (to ask for their version).
// shortcut: file is over 300 lines because it holds its tests; split when detection grows.

use super::{KnownLocation, LocationEnv, RuntimeAdapter, Version, adapter, registry};
use serde::Serialize;
use std::collections::HashSet;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use ts_rs::TS;

/// Whether a found runtime may be used.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "status", rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub enum Support {
    /// At or above the minimum version.
    Supported,
    /// Below the minimum version; shown to the user with the reason.
    TooOld {
        /// The oldest version Jolt supports.
        minimum: Version,
    },
}

/// One validated runtime executable.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct Installed {
    /// Adapter id: `node`, `bun`, `deno`.
    pub id: &'static str,
    /// Name shown to people: `Node.js`, `Bun`, `Deno`.
    pub name: &'static str,
    /// The version the executable reported.
    pub version: Version,
    /// Canonicalised executable path.
    pub path: PathBuf,
    /// How it was found: `pinned`, `PATH`, a known location's `how`, or `login shell`.
    pub found_by: String,
    /// Whether the version is new enough.
    pub support: Support,
}

/// Settings for [`detect`].
#[derive(Debug, Clone)]
pub struct DetectOptions {
    /// Node.js executables Jolt installed itself (`managed::executables`).
    /// They are tried right after pinned paths and found by `managed`.
    pub managed: Vec<PathBuf>,
    /// `(adapter id, executable path)` pairs the user pinned in settings.
    pub pinned: Vec<(String, PathBuf)>,
    /// Ask the user's login shell for its `PATH` when something is missing (macOS and Linux).
    pub use_login_shell: bool,
    /// How long one version command may run before it is killed.
    pub version_timeout: Duration,
}

impl Default for DetectOptions {
    fn default() -> Self {
        DetectOptions {
            managed: Vec::new(),
            pinned: Vec::new(),
            use_login_shell: true,
            version_timeout: Duration::from_secs(3),
        }
    }
}

const LOGIN_SHELL_TIMEOUT: Duration = Duration::from_secs(5);

/// A file that might be a runtime, and how we came to look at it.
struct Candidate {
    adapter: &'static dyn RuntimeAdapter,
    path: PathBuf,
    found_by: String,
}

/// Finds every installed runtime. Never panics; candidates that fail validation are left out.
/// Results follow registry order, then the order candidates were tried.
pub fn detect(options: &DetectOptions) -> Vec<Installed> {
    let path_dirs: Vec<PathBuf> = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).collect())
        .unwrap_or_default();
    detect_with(options, &path_dirs, &location_env(), &login_shell_path)
}

/// The runtime to use for `id`: the first supported entry of that id in `detect`'s order.
pub fn preferred<'a>(installed: &'a [Installed], id: &str) -> Option<&'a Installed> {
    installed
        .iter()
        .find(|i| i.id == id && i.support == Support::Supported)
}

/// The real environment for `known_locations`.
pub fn location_env() -> LocationEnv {
    let var = |name: &str| std::env::var_os(name).filter(|v| !v.is_empty());
    let names = [
        "APPDATA",
        "LOCALAPPDATA",
        "ProgramFiles",
        "ProgramData",
        "XDG_DATA_HOME",
        "NVM_DIR",
        "FNM_DIR",
        "VOLTA_HOME",
        "ASDF_DATA_DIR",
        "BUN_INSTALL",
        "DENO_INSTALL",
    ];
    LocationEnv {
        os: std::env::consts::OS,
        // A relative fallback would search the current folder; this path never exists.
        home: var("HOME")
            .or_else(|| var("USERPROFILE"))
            .map_or_else(|| PathBuf::from("/jolt-no-home"), PathBuf::from),
        vars: names
            .iter()
            .filter_map(|n| var(n).map(|v| (n.to_string(), PathBuf::from(v))))
            .collect(),
    }
}

/// Homebrew's install folders on `env.os`; shared by the adapters.
pub(super) fn homebrew(env: &LocationEnv) -> Vec<KnownLocation> {
    let dirs: &[&str] = match env.os {
        "macos" => &["/opt/homebrew/bin", "/usr/local/bin"],
        "linux" => &["/home/linuxbrew/.linuxbrew/bin"],
        _ => &[],
    };
    dirs.iter()
        .map(|d| KnownLocation::Dir {
            how: "Homebrew",
            dir: d.into(),
        })
        .collect()
}

/// Scoop's shims folder (Windows only); shared by Bun and Deno.
pub(super) fn scoop_shims(env: &LocationEnv) -> Vec<KnownLocation> {
    if env.os != "windows" {
        return Vec::new();
    }
    vec![KnownLocation::Dir {
        how: "Scoop",
        dir: env.home.join("scoop/shims"),
    }]
}

/// asdf and mise installs (not on Windows). The two managers name some tools differently.
pub(super) fn asdf_and_mise(
    env: &LocationEnv,
    asdf_name: &str,
    mise_name: &str,
) -> Vec<KnownLocation> {
    if env.os == "windows" {
        return Vec::new();
    }
    let asdf = env
        .var("ASDF_DATA_DIR")
        .map_or_else(|| env.home.join(".asdf"), Path::to_path_buf);
    vec![
        KnownLocation::Versions {
            how: "asdf",
            root: asdf.join("installs").join(asdf_name),
            inner: "bin".into(),
        },
        KnownLocation::Versions {
            how: "mise",
            root: env.home.join(".local/share/mise/installs").join(mise_name),
            inner: "bin".into(),
        },
    ]
}

/// The whole algorithm with its inputs passed in, so tests need no real environment.
fn detect_with(
    options: &DetectOptions,
    path_dirs: &[PathBuf],
    env: &LocationEnv,
    login_path: &dyn Fn() -> Option<String>,
) -> Vec<Installed> {
    let mut seen = HashSet::new();
    let mut found = validate(
        first_pass_candidates(options, path_dirs, env),
        &mut seen,
        options.version_timeout,
    );
    let missing = registry()
        .iter()
        .any(|a| !found.iter().any(|i| i.id == a.id()));
    let login = (missing && options.use_login_shell && !cfg!(windows))
        .then(login_path)
        .flatten();
    if let Some(path) = login {
        let dirs: Vec<PathBuf> = std::env::split_paths(&path).collect();
        let candidates = path_candidates(&dirs, "login shell");
        found.extend(validate(candidates, &mut seen, options.version_timeout));
    }
    // Stable sort: registry order between runtimes, discovery order within one.
    let rank = |id: &str| registry().iter().position(|a| a.id() == id);
    found.sort_by_key(|i| rank(i.id));
    found
}

fn first_pass_candidates(
    options: &DetectOptions,
    path_dirs: &[PathBuf],
    env: &LocationEnv,
) -> Vec<Candidate> {
    let mut out = Vec::new();
    for (id, path) in &options.pinned {
        if let Some(adapter) = adapter(id) {
            out.push(Candidate {
                adapter,
                path: path.clone(),
                found_by: "pinned".into(),
            });
        }
    }
    // After pins, which the user chose by hand. Only Node.js is ever managed (ADR 0022).
    if let Some(node) = adapter("node") {
        for path in &options.managed {
            out.push(Candidate {
                adapter: node,
                path: path.clone(),
                found_by: "managed".into(),
            });
        }
    }
    out.extend(path_candidates(path_dirs, "PATH"));
    for adapter in registry() {
        for location in adapter.known_locations(env) {
            match location {
                KnownLocation::Dir { how, dir } => out.push(Candidate {
                    adapter: *adapter,
                    path: dir.join(exe_name(*adapter)),
                    found_by: how.into(),
                }),
                KnownLocation::Versions { how, root, inner } => {
                    for version_dir in version_folders(&root) {
                        out.push(Candidate {
                            adapter: *adapter,
                            path: version_dir.join(&inner).join(exe_name(*adapter)),
                            found_by: how.into(),
                        });
                    }
                }
            }
        }
    }
    out
}

/// One candidate per runtime per folder. Relative folders are skipped: an empty
/// `PATH` entry would otherwise mean the current folder.
fn path_candidates(dirs: &[PathBuf], found_by: &str) -> Vec<Candidate> {
    let mut out = Vec::new();
    for adapter in registry() {
        for dir in dirs.iter().filter(|d| d.is_absolute()) {
            out.push(Candidate {
                adapter: *adapter,
                path: dir.join(exe_name(*adapter)),
                found_by: found_by.into(),
            });
        }
    }
    out
}

fn exe_name(adapter: &dyn RuntimeAdapter) -> String {
    let suffix = if cfg!(windows) { ".exe" } else { "" };
    format!("{}{suffix}", adapter.executable())
}

/// Sub-folders of `root`, newest version first. Missing folders give nothing.
fn version_folders(root: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(root) else {
        return Vec::new();
    };
    let mut folders: Vec<(Option<Version>, PathBuf)> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_dir())
        .map(|p| {
            (
                Version::find_in(&p.file_name().unwrap_or_default().to_string_lossy()),
                p,
            )
        })
        .collect();
    folders.sort_by(|a, b| b.cmp(a));
    folders.into_iter().map(|(_, p)| p).collect()
}

/// Canonicalises, drops duplicates (first finder wins), and runs the version
/// commands in parallel. Keeps candidate order.
fn validate(
    candidates: Vec<Candidate>,
    seen: &mut HashSet<PathBuf>,
    timeout: Duration,
) -> Vec<Installed> {
    let unique: Vec<(Candidate, PathBuf)> = candidates
        .into_iter()
        .filter_map(|c| {
            let real = std::fs::canonicalize(&c.path)
                .ok()
                .filter(|p| p.is_file())?;
            seen.insert(real.clone()).then_some((c, real))
        })
        .collect();
    std::thread::scope(|scope| {
        let handles: Vec<_> = unique
            .into_iter()
            .map(|(c, real)| scope.spawn(move || check(c, real, timeout)))
            .collect();
        handles
            .into_iter()
            .filter_map(|h| h.join().ok().flatten())
            .collect()
    })
}

fn check(c: Candidate, path: PathBuf, timeout: Duration) -> Option<Installed> {
    let mut cmd = Command::new(&path);
    cmd.args(c.adapter.version_args());
    let version = c.adapter.parse_version(&run_for_stdout(cmd, timeout)?)?;
    let minimum = c.adapter.minimum_version();
    Some(Installed {
        id: c.adapter.id(),
        name: c.adapter.display_name(),
        version,
        path,
        found_by: c.found_by,
        support: if version < minimum {
            Support::TooOld { minimum }
        } else {
            Support::Supported
        },
    })
}

/// Runs a command with stdin closed and returns its stdout, or `None` if it
/// could not start or ran past `timeout` (then it is killed).
fn run_for_stdout(mut cmd: Command, timeout: Duration) -> Option<String> {
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let deadline = Instant::now() + timeout;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return None;
            }
        }
    }
    // Version output is tiny, so it fits the pipe buffer and waiting before reading is safe.
    let mut text = String::new();
    child.stdout.take()?.read_to_string(&mut text).ok()?;
    Some(text)
}

/// The `PATH` of the user's login shell, asked once per process. Apps started
/// from the Dock do not inherit the shell's `PATH`, which is where nvm and friends live.
fn login_shell_path() -> Option<String> {
    static CACHE: OnceLock<Option<String>> = OnceLock::new();
    CACHE
        .get_or_init(|| {
            const START: &str = "__JOLT_PATH_START_7c1e__";
            const END: &str = "__JOLT_PATH_END_7c1e__";
            let (shell, flags) = match std::env::var("SHELL") {
                Ok(s) if !s.is_empty() => (s, "-ilc"),
                _ => ("/bin/sh".to_string(), "-lc"),
            };
            let mut cmd = Command::new(shell);
            cmd.arg(flags)
                .arg(format!("printf '%s' '{START}'\"$PATH\"'{END}'"));
            let out = run_for_stdout(cmd, LOGIN_SHELL_TIMEOUT)?;
            let (_, rest) = out.split_once(START)?;
            Some(rest.split_once(END)?.0.to_string())
        })
        .clone()
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    /// A unique temporary folder, removed when dropped.
    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Temp {
            let dir =
                std::env::temp_dir().join(format!("jolt-detect-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Temp(dir.canonicalize().unwrap())
        }
        /// Writes an executable shell script at `rel` with the given body.
        fn script(&self, rel: &str, body: &str) -> PathBuf {
            let path = self.0.join(rel);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(&path, format!("#!/bin/sh\n{body}\n")).unwrap();
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755)).unwrap();
            path
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn opts() -> DetectOptions {
        DetectOptions {
            use_login_shell: false,
            ..DetectOptions::default()
        }
    }

    fn empty_env() -> LocationEnv {
        LocationEnv {
            os: "linux",
            home: "/jolt-test-nohome".into(),
            vars: vec![],
        }
    }

    fn run(options: &DetectOptions, path: &[&Path], env: &LocationEnv) -> Vec<Installed> {
        let dirs: Vec<PathBuf> = path.iter().map(|p| p.to_path_buf()).collect();
        detect_with(options, &dirs, env, &|| None)
    }

    #[test]
    fn path_order_is_kept_and_both_copies_are_found() {
        let t = Temp::new("order");
        t.script("a/node", "echo v22.13.0");
        t.script("b/node", "echo v24.0.0");
        let found = run(&opts(), &[&t.0.join("a"), &t.0.join("b")], &empty_env());
        let versions: Vec<_> = found.iter().map(|i| i.version.to_string()).collect();
        assert_eq!(versions, ["22.13.0", "24.0.0"]);
        assert_eq!(found[0].found_by, "PATH");
        assert_eq!(
            preferred(&found, "node").unwrap().version,
            Version::new(22, 13, 0)
        );
        assert!(preferred(&found, "bun").is_none());
    }

    #[test]
    fn version_folders_come_newest_first() {
        let t = Temp::new("versions");
        t.script("nvm/v22.9.0/bin/node", "echo v22.9.0");
        t.script("nvm/v22.12.1/bin/node", "echo v22.12.1");
        let env = LocationEnv {
            vars: vec![("NVM_DIR".into(), t.0.join("nvm-home"))],
            ..empty_env()
        };
        std::fs::create_dir_all(t.0.join("nvm-home/versions")).unwrap();
        std::fs::rename(t.0.join("nvm"), t.0.join("nvm-home/versions/node")).unwrap();
        let found = run(&opts(), &[], &env);
        let versions: Vec<_> = found.iter().map(|i| i.version.to_string()).collect();
        assert_eq!(versions, ["22.12.1", "22.9.0"]);
        assert_eq!(found[0].found_by, "nvm");
        assert_eq!(
            found[1].support,
            Support::TooOld {
                minimum: Version::new(22, 12, 0)
            }
        );
    }

    #[test]
    fn same_file_reached_twice_is_listed_once() {
        let t = Temp::new("dedupe");
        t.script("a/node", "echo v23.0.0");
        std::fs::create_dir_all(t.0.join("b")).unwrap();
        std::os::unix::fs::symlink(t.0.join("a/node"), t.0.join("b/node")).unwrap();
        let found = run(&opts(), &[&t.0.join("a"), &t.0.join("b")], &empty_env());
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].path, t.0.join("a/node"));
    }

    #[test]
    fn too_old_runtimes_are_returned_and_not_preferred() {
        let t = Temp::new("old");
        t.script("bun", "echo 1.1.0");
        let found = run(&opts(), &[&t.0], &empty_env());
        assert_eq!(found.len(), 1);
        assert_eq!(
            found[0].support,
            Support::TooOld {
                minimum: Version::new(1, 2, 0)
            }
        );
        assert!(preferred(&found, "bun").is_none());
    }

    #[test]
    fn a_slow_version_command_is_killed_at_the_timeout() {
        let t = Temp::new("slow");
        t.script("node", "exec sleep 30");
        let options = DetectOptions {
            version_timeout: Duration::from_millis(300),
            ..opts()
        };
        let start = Instant::now();
        let found = run(&options, &[&t.0], &empty_env());
        assert!(found.is_empty());
        assert!(
            start.elapsed() < Duration::from_secs(3),
            "took {:?}",
            start.elapsed()
        );
    }

    #[test]
    fn garbage_output_is_left_out() {
        let t = Temp::new("garbage");
        t.script("node", "echo not a version");
        t.script("deno", "exit 1");
        assert!(run(&opts(), &[&t.0], &empty_env()).is_empty());
    }

    #[test]
    fn a_pinned_path_wins_over_path() {
        let t = Temp::new("pinned");
        t.script("path/node", "echo v22.13.0");
        let pinned = t.script("mine/node-custom", "echo v25.1.0");
        let options = DetectOptions {
            pinned: vec![("node".into(), pinned.clone())],
            ..opts()
        };
        let found = run(&options, &[&t.0.join("path")], &empty_env());
        assert_eq!(found[0].found_by, "pinned");
        assert_eq!(found[0].path, pinned);
        assert_eq!(
            preferred(&found, "node").unwrap().version,
            Version::new(25, 1, 0)
        );
    }

    #[test]
    fn the_login_shell_is_asked_only_when_something_is_missing() {
        let t = Temp::new("login");
        t.script("shell/bun", "echo 1.2.4");
        let shell_path = t.0.join("shell").to_string_lossy().to_string();
        let options = DetectOptions {
            use_login_shell: true,
            ..opts()
        };
        let found = detect_with(&options, &[], &empty_env(), &|| Some(shell_path.clone()));
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].found_by, "login shell");
        let off = detect_with(&opts(), &[], &empty_env(), &|| Some(shell_path.clone()));
        assert!(off.is_empty());
    }

    #[test]
    fn location_env_reads_home() {
        assert!(location_env().home.is_absolute());
    }
}
