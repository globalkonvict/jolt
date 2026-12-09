//! Finds the shells the terminal panel can start.
//!
//! Why it exists: the user picks a shell from a list, and the terminal starts
//! only shells from that list (an allow-list, so the window cannot start any
//! other program). On macOS and Linux the list is `/etc/shells` plus `$SHELL`;
//! on Windows it is PowerShell, Windows PowerShell, Command Prompt and Git Bash.
//! Talks to: the file system and environment variables only. The real inputs
//! are read in [`shells`]; the rules take them as arguments so tests can fake them.
//! Over 300 lines only because of its tests.

use super::Shell;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

/// The shells installed on this machine: the user's own (the default) first,
/// then the rest by name.
pub fn shells() -> Vec<Shell> {
    let var = |name: &str| std::env::var(name).ok().filter(|v| !v.is_empty());
    if cfg!(windows) {
        // A relative PATH entry would mean the current folder, which is not a place to find shells.
        let path_dirs: Vec<String> = std::env::var_os("PATH")
            .map(|p| std::env::split_paths(&p).collect::<Vec<_>>())
            .unwrap_or_default()
            .iter()
            .filter(|d| d.is_absolute())
            .map(|d| d.to_string_lossy().into_owned())
            .collect();
        windows_shells(&path_dirs, &var, &|path| Path::new(path).is_file())
    } else {
        let listed = std::fs::read_to_string("/etc/shells").unwrap_or_default();
        let user_shell = var("SHELL");
        unix_shells(
            &listed,
            user_shell.as_deref(),
            std::env::consts::OS,
            &executable,
        )
    }
}

/// The rules for macOS and Linux. `real` gives an existing executable file's
/// canonical path, or `None`; two paths with the same real file are one shell.
fn unix_shells(
    listed: &str,
    user_shell: Option<&str>,
    os: &str,
    real: &dyn Fn(&str) -> Option<PathBuf>,
) -> Vec<Shell> {
    let fallbacks: &[&str] = if os == "macos" {
        &["/bin/zsh"]
    } else {
        &["/bin/bash", "/bin/sh"]
    };
    let usable = |path: &&str| Path::new(path).is_absolute() && real(path).is_some();
    let default = user_shell
        .into_iter()
        .chain(fallbacks.iter().copied())
        .find(usable);
    let lines = listed
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'));
    // The default goes first so that, of two paths to one file, its spelling is kept.
    let mut seen = HashSet::new();
    let paths: Vec<&str> = default
        .into_iter()
        .chain(lines)
        .filter(|path| Path::new(path).is_absolute() && real(path).is_some_and(|f| seen.insert(f)))
        .collect();
    let names = paths.iter().map(|path| file_name(path)).collect::<Vec<_>>();
    let shells = paths
        .iter()
        .zip(&names)
        .map(|(path, name)| Shell {
            // Two shells with one name (`/bin/bash`, `/opt/homebrew/bin/bash`) show their folder.
            name: if names.iter().filter(|n| *n == name).count() > 1 {
                format!("{name} ({})", folder(path))
            } else {
                name.clone()
            },
            path: path.to_string(),
            default: Some(*path) == default,
        })
        .collect();
    sorted(shells)
}

/// The rules for Windows. `path_dirs` are the absolute `PATH` folders, `var`
/// reads an environment variable, and `exists` says whether a file is there.
fn windows_shells(
    path_dirs: &[String],
    var: &dyn Fn(&str) -> Option<String>,
    exists: &dyn Fn(&str) -> bool,
) -> Vec<Shell> {
    let root = var("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    let in_folder = |dir: &str, file: &str| format!(r"{}\{file}", dir.trim_end_matches('\\'));
    let pwsh = path_dirs
        .iter()
        .map(|dir| in_folder(dir, "pwsh.exe"))
        .find(|path| exists(path));
    let git_bash = [
        ("ProgramFiles", r"Git\bin\bash.exe"),
        ("ProgramFiles(x86)", r"Git\bin\bash.exe"),
        ("LOCALAPPDATA", r"Programs\Git\bin\bash.exe"),
    ]
    .into_iter()
    .filter_map(|(name, rest)| var(name).map(|dir| in_folder(&dir, rest)))
    .find(|path| exists(path));
    let default = if pwsh.is_some() {
        "PowerShell"
    } else {
        "Windows PowerShell"
    };
    let candidates = [
        ("PowerShell", pwsh),
        (
            "Windows PowerShell",
            Some(in_folder(
                &root,
                r"System32\WindowsPowerShell\v1.0\powershell.exe",
            )),
        ),
        (
            "Command Prompt",
            Some(var("ComSpec").unwrap_or_else(|| in_folder(&root, r"System32\cmd.exe"))),
        ),
        ("Git Bash", git_bash),
    ];
    let shells = candidates
        .into_iter()
        .filter_map(|(name, path)| {
            let path = path.filter(|p| exists(p))?;
            Some(Shell {
                name: name.into(),
                path,
                default: name == default,
            })
        })
        .collect();
    sorted(shells)
}

/// The default shell first, then the rest by name.
fn sorted(mut shells: Vec<Shell>) -> Vec<Shell> {
    shells.sort_by(|a, b| b.default.cmp(&a.default).then_with(|| a.name.cmp(&b.name)));
    shells
}

fn file_name(path: &str) -> String {
    Path::new(path)
        .file_name()
        .map_or_else(|| path.to_string(), |n| n.to_string_lossy().into_owned())
}

fn folder(path: &str) -> String {
    Path::new(path)
        .parent()
        .map_or_else(String::new, |p| p.display().to_string())
}

/// The canonical path of `path` when it is an executable file.
fn executable(path: &str) -> Option<PathBuf> {
    let real = std::fs::canonicalize(path).ok()?;
    let meta = std::fs::metadata(&real).ok()?;
    (meta.is_file() && can_execute(&meta)).then_some(real)
}

#[cfg(unix)]
fn can_execute(meta: &std::fs::Metadata) -> bool {
    use std::os::unix::fs::PermissionsExt;
    meta.permissions().mode() & 0o111 != 0
}

#[cfg(not(unix))]
fn can_execute(_meta: &std::fs::Metadata) -> bool {
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    /// A fake file system: each path maps to the real file it resolves to.
    fn files(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<PathBuf> {
        let map: HashMap<String, PathBuf> = pairs
            .iter()
            .map(|(path, real)| (path.to_string(), PathBuf::from(real)))
            .collect();
        move |path| map.get(path).cloned()
    }

    fn summary(shells: &[Shell]) -> Vec<(String, String, bool)> {
        shells
            .iter()
            .map(|s| (s.name.clone(), s.path.clone(), s.default))
            .collect()
    }

    fn row(name: &str, path: &str, default: bool) -> (String, String, bool) {
        (name.into(), path.into(), default)
    }

    const ETC_SHELLS: &str = "# List of acceptable shells\n\n/bin/bash\n/bin/csh\n  /bin/sh  \n/bin/zsh\n/usr/bin/missing\n/usr/bin/bash\nrelative/sh\n";

    #[test]
    fn listed_shells_that_exist_come_default_first_then_by_name() {
        let real = files(&[
            ("/bin/bash", "/bin/bash"),
            ("/bin/csh", "/bin/csh"),
            ("/bin/sh", "/bin/sh"),
            ("/bin/zsh", "/bin/zsh"),
            // On Linux with a merged /usr, both spellings are one file.
            ("/usr/bin/bash", "/bin/bash"),
            ("relative/sh", "/bin/sh"),
        ]);
        let found = unix_shells(ETC_SHELLS, Some("/bin/zsh"), "linux", &real);
        assert_eq!(
            summary(&found),
            [
                row("zsh", "/bin/zsh", true),
                row("bash", "/bin/bash", false),
                row("csh", "/bin/csh", false),
                row("sh", "/bin/sh", false),
            ]
        );
    }

    #[test]
    fn shell_is_added_when_not_listed_and_its_spelling_wins_over_a_twin() {
        let real = files(&[
            ("/bin/bash", "/usr/bin/bash"),
            ("/usr/bin/bash", "/usr/bin/bash"),
            (
                "/opt/homebrew/bin/fish",
                "/opt/homebrew/Cellar/fish/bin/fish",
            ),
        ]);
        let listed = "/bin/bash\n";
        let found = unix_shells(listed, Some("/opt/homebrew/bin/fish"), "macos", &real);
        assert_eq!(
            summary(&found),
            [
                row("fish", "/opt/homebrew/bin/fish", true),
                row("bash", "/bin/bash", false),
            ]
        );
        let found = unix_shells(listed, Some("/usr/bin/bash"), "linux", &real);
        assert_eq!(summary(&found), [row("bash", "/usr/bin/bash", true)]);
    }

    #[test]
    fn two_shells_with_one_name_show_their_folders() {
        let real = files(&[
            ("/bin/bash", "/bin/bash"),
            (
                "/opt/homebrew/bin/bash",
                "/opt/homebrew/Cellar/bash/bin/bash",
            ),
            ("/bin/zsh", "/bin/zsh"),
        ]);
        let listed = "/bin/bash\n/opt/homebrew/bin/bash\n";
        let found = unix_shells(listed, Some("/bin/zsh"), "macos", &real);
        assert_eq!(
            summary(&found),
            [
                row("zsh", "/bin/zsh", true),
                row("bash (/bin)", "/bin/bash", false),
                row("bash (/opt/homebrew/bin)", "/opt/homebrew/bin/bash", false),
            ]
        );
    }

    #[test]
    fn without_a_usable_shell_variable_the_system_default_is_used() {
        let real = files(&[("/bin/zsh", "/bin/zsh"), ("/bin/sh", "/bin/sh")]);
        let mac = unix_shells("/bin/sh\n", Some("/gone/zsh"), "macos", &real);
        assert_eq!(
            summary(&mac),
            [row("zsh", "/bin/zsh", true), row("sh", "/bin/sh", false)]
        );
        // No /bin/bash here, so Linux falls back to /bin/sh.
        let linux = unix_shells("", None, "linux", &real);
        assert_eq!(summary(&linux), [row("sh", "/bin/sh", true)]);
        assert!(unix_shells("", None, "linux", &files(&[])).is_empty());
    }

    fn windows(path: &[&str], files: &[&str]) -> Vec<(String, String, bool)> {
        let vars: HashMap<&str, &str> = [
            ("SystemRoot", r"C:\Windows"),
            ("ComSpec", r"C:\Windows\system32\cmd.exe"),
            ("ProgramFiles", r"C:\Program Files"),
            ("LOCALAPPDATA", r"C:\Users\me\AppData\Local"),
        ]
        .into();
        let var = |name: &str| vars.get(name).map(|v| v.to_string());
        let dirs: Vec<String> = path.iter().map(|d| d.to_string()).collect();
        let exists = |p: &str| files.contains(&p);
        summary(&windows_shells(&dirs, &var, &exists))
    }

    const POWERSHELL: &str = r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe";
    const CMD: &str = r"C:\Windows\system32\cmd.exe";

    #[test]
    fn windows_prefers_powershell_7_from_path() {
        let pwsh = r"C:\Program Files\PowerShell\7\pwsh.exe";
        let git = r"C:\Users\me\AppData\Local\Programs\Git\bin\bash.exe";
        let found = windows(
            &[r"C:\Windows\system32", r"C:\Program Files\PowerShell\7\"],
            &[pwsh, POWERSHELL, CMD, git],
        );
        assert_eq!(
            found,
            [
                row("PowerShell", pwsh, true),
                row("Command Prompt", CMD, false),
                row("Git Bash", git, false),
                row("Windows PowerShell", POWERSHELL, false),
            ]
        );
    }

    #[test]
    fn windows_falls_back_to_windows_powershell() {
        let found = windows(&[r"C:\Windows\system32"], &[POWERSHELL, CMD]);
        assert_eq!(
            found,
            [
                row("Windows PowerShell", POWERSHELL, true),
                row("Command Prompt", CMD, false),
            ]
        );
    }

    #[cfg(unix)]
    #[test]
    fn the_real_machine_lists_a_default_shell_that_exists() {
        let found = shells();
        assert!(found.iter().filter(|s| s.default).count() <= 1);
        assert!(found.iter().all(|s| executable(&s.path).is_some()));
        assert!(found.first().is_none_or(|s| s.default));
    }
}
