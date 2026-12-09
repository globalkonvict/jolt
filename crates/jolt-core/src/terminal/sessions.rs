//! Runs shells in pseudo-terminals: start, type into, resize and close them.
//!
//! Why it exists: the terminal panel needs a real terminal device, so programs
//! see a TTY (colours, line editing, `vim`). This module checks what the window
//! asks for against the allow-list of shells, starts the shell, and keeps each
//! open terminal's handles; `pump` moves the bytes.
//! Talks to: `portable-pty` (Unix ptys, Windows ConPTY), the shells it starts,
//! `pump`, and the caller's [`TerminalSink`], which in the app is a Tauri channel.
//! Over 300 lines only because of its tests.

use super::{Shell, TerminalEvent, TerminalSpec, pump};
use portable_pty::{ChildKiller, CommandBuilder, MasterPty, PtySize, native_pty_system};
use std::collections::HashMap;
use std::fmt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, MutexGuard};

/// Where a terminal's events go; called from the terminal's own thread.
pub type TerminalSink = Box<dyn Fn(TerminalEvent) + Send>;

/// Widths and heights outside 1..=1000 cells are clamped.
const MAX_CELLS: u16 = 1000;
/// Shells that take `-l` to run as a login shell, which loads the user's PATH and prompt.
const LOGIN_SHELLS: &[&str] = &[
    "sh", "bash", "zsh", "ksh", "mksh", "oksh", "dash", "ash", "yash", "fish",
];

/// A problem starting or using a terminal. Messages say what to do next.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TerminalError {
    /// No shell was found on this computer.
    NoShell,
    /// The shell asked for is not one of [`super::shells`].
    UnknownShell {
        /// The path asked for.
        path: String,
    },
    /// The folder to start in is not an existing folder.
    MissingFolder {
        /// The folder asked for.
        path: String,
    },
    /// The pseudo-terminal could not be opened, or the shell could not start.
    Start {
        /// The shell's path.
        shell: String,
        /// What the operating system said.
        detail: String,
    },
    /// No open terminal has this id; it was closed.
    Closed {
        /// The terminal's id.
        id: u32,
    },
    /// The terminal could not be resized.
    Resize {
        /// What the operating system said.
        detail: String,
    },
}

impl fmt::Display for TerminalError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            TerminalError::NoShell => write!(
                f,
                "no shell was found on this computer. Install one, such as bash or PowerShell, and open the terminal again."
            ),
            TerminalError::UnknownShell { path } => write!(
                f,
                "`{path}` is not one of the shells Jolt found. Pick a shell from the list."
            ),
            TerminalError::MissingFolder { path } => write!(
                f,
                "the folder `{path}` does not exist. Pick another folder, or open the terminal in your home folder."
            ),
            TerminalError::Start { shell, detail } => write!(
                f,
                "`{shell}` could not start ({detail}). Pick another shell from the list."
            ),
            TerminalError::Closed { id } => {
                write!(f, "terminal {id} has closed. Open a new terminal.")
            }
            TerminalError::Resize { detail } => write!(
                f,
                "the terminal could not be resized ({detail}). Close it and open a new one."
            ),
        }
    }
}

impl std::error::Error for TerminalError {}

/// What a spec asks for, after it was checked.
#[derive(Debug, PartialEq, Eq)]
struct Launch {
    shell: String,
    cwd: PathBuf,
    cols: u16,
    rows: u16,
}

/// One running terminal: the parts the commands use. The pump owns the child.
struct Terminal {
    master: Mutex<Box<dyn MasterPty + Send>>,
    /// Typed input for the writer thread; dropping it ends that thread.
    input: Sender<Vec<u8>>,
    killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
}

/// The open terminals. Every method takes `&self`, so the app can share one.
#[derive(Default)]
pub struct Terminals {
    last_id: AtomicU32,
    open: Mutex<HashMap<u32, Arc<Terminal>>>,
}

impl Terminals {
    /// Starts a shell from `shells` (the allow-list) and returns the terminal's id.
    /// Everything the shell writes, and then its exit, goes to `sink`.
    pub fn open(
        &self,
        spec: &TerminalSpec,
        shells: &[Shell],
        sink: TerminalSink,
    ) -> Result<u32, TerminalError> {
        let launch = launch(spec, shells)?;
        let failed = |detail: String| TerminalError::Start {
            shell: launch.shell.clone(),
            detail,
        };
        let size = PtySize {
            cols: launch.cols,
            rows: launch.rows,
            ..PtySize::default()
        };
        let pair = native_pty_system()
            .openpty(size)
            .map_err(|e| failed(e.to_string()))?;
        let reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| failed(e.to_string()))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| failed(e.to_string()))?;
        // Last, so nothing after it can fail and leave a shell running with nobody reading it.
        let child = pair
            .slave
            .spawn_command(command(&launch))
            .map_err(|e| failed(e.to_string()))?;
        // Only the shell may hold the device's other end, or its exit would never end the output.
        drop(pair.slave);
        let killer = child.clone_killer();
        let input = pump::start(reader, writer, child, sink);
        let id = self.last_id.fetch_add(1, Ordering::Relaxed) + 1;
        let terminal = Terminal {
            master: Mutex::new(pair.master),
            input,
            killer: Mutex::new(killer),
        };
        self.list().insert(id, Arc::new(terminal));
        Ok(id)
    }

    /// Sends what the user typed. Returns at once; the writer thread delivers it in order.
    pub fn write(&self, id: u32, data: &str) -> Result<(), TerminalError> {
        let terminal = self.get(id)?;
        // A send fails only when the shell has gone; its exit event says so already.
        let _ = terminal.input.send(data.as_bytes().to_vec());
        Ok(())
    }

    /// Tells the terminal its new size, clamped to 1..=1000 cells each way.
    pub fn resize(&self, id: u32, cols: u16, rows: u16) -> Result<(), TerminalError> {
        let size = PtySize {
            cols: cols.clamp(1, MAX_CELLS),
            rows: rows.clamp(1, MAX_CELLS),
            ..PtySize::default()
        };
        let terminal = self.get(id)?;
        let master = terminal.master.lock().unwrap_or_else(|e| e.into_inner());
        master.resize(size).map_err(|e| TerminalError::Resize {
            detail: e.to_string(),
        })
    }

    /// Ends a terminal's shell. An unknown id is ignored: it may have closed already.
    ///
    /// On Unix the shell gets SIGHUP, as when a terminal window closes: bash, zsh
    /// and fish pass it on to their jobs, and when the shell (the session leader)
    /// exits, the kernel sends SIGHUP to the foreground job too. Dropping the device
    /// then hangs up anything left holding it once the reader lets go. On Windows
    /// the shell is terminated, and closing the pseudo console ends the programs
    /// attached to it. Jobs started with `nohup` or `disown` survive, as anywhere.
    pub fn close(&self, id: u32) {
        let Some(terminal) = self.list().remove(&id) else {
            return;
        };
        let mut killer = terminal.killer.lock().unwrap_or_else(|e| e.into_inner());
        // It may have exited already, which is what we want anyway.
        let _ = killer.kill();
    }

    /// Ends every terminal. Call when the app exits.
    pub fn close_all(&self) {
        let ids: Vec<u32> = self.list().keys().copied().collect();
        ids.into_iter().for_each(|id| self.close(id));
    }

    fn get(&self, id: u32) -> Result<Arc<Terminal>, TerminalError> {
        self.list()
            .get(&id)
            .cloned()
            .ok_or(TerminalError::Closed { id })
    }

    fn list(&self) -> MutexGuard<'_, HashMap<u32, Arc<Terminal>>> {
        // A command that panicked leaves the list as it was; it is still right.
        self.open.lock().unwrap_or_else(|e| e.into_inner())
    }
}

impl Drop for Terminals {
    fn drop(&mut self) {
        self.close_all();
    }
}

/// Checks a spec from the window: the shell must be one of `shells` and the
/// folder must exist. An empty shell means the default one.
fn launch(spec: &TerminalSpec, shells: &[Shell]) -> Result<Launch, TerminalError> {
    let shell = if spec.shell.is_empty() {
        let default = shells.iter().find(|s| s.default).or(shells.first());
        default.ok_or(TerminalError::NoShell)?
    } else {
        let listed = shells.iter().find(|s| s.path == spec.shell);
        listed.ok_or_else(|| TerminalError::UnknownShell {
            path: spec.shell.clone(),
        })?
    };
    let cwd = match &spec.cwd {
        Some(folder) => PathBuf::from(folder),
        None => std::env::home_dir().unwrap_or_else(std::env::temp_dir),
    };
    // A relative folder would depend on where the app was started from.
    if !cwd.is_absolute() || !cwd.is_dir() {
        return Err(TerminalError::MissingFolder {
            path: cwd.display().to_string(),
        });
    }
    Ok(Launch {
        shell: shell.path.clone(),
        cwd,
        cols: spec.cols.clamp(1, MAX_CELLS),
        rows: spec.rows.clamp(1, MAX_CELLS),
    })
}

/// The shell's command line and environment.
fn command(launch: &Launch) -> CommandBuilder {
    let mut command = CommandBuilder::new(&launch.shell);
    // Apps opened from the Dock get a bare environment; a login shell loads the user's own.
    let name = Path::new(&launch.shell).file_name().unwrap_or_default();
    if cfg!(unix) && LOGIN_SHELLS.iter().any(|login| name == *login) {
        command.arg("-l");
    }
    command.cwd(&launch.cwd);
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    if command.get_env("LANG").is_none() && command.get_env("LC_ALL").is_none() {
        // Every macOS has en_US; minimal Linux systems may have only C.UTF-8.
        let lang = if cfg!(target_os = "macos") {
            "en_US.UTF-8"
        } else {
            "C.UTF-8"
        };
        command.env("LANG", lang);
    }
    command
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spec(shell: &str, cwd: Option<&str>, cols: u16, rows: u16) -> TerminalSpec {
        TerminalSpec {
            shell: shell.into(),
            cwd: cwd.map(Into::into),
            cols,
            rows,
        }
    }

    fn shell(path: &str, default: bool) -> Shell {
        Shell {
            name: path.into(),
            path: path.into(),
            default,
        }
    }

    #[test]
    fn an_empty_shell_means_the_default_and_sizes_are_clamped() {
        let shells = [shell("/bin/sh", false), shell("/bin/zsh", true)];
        let home = std::env::temp_dir();
        let got = launch(&spec("", home.to_str(), 0, 5000), &shells).unwrap();
        assert_eq!(
            got,
            Launch {
                shell: "/bin/zsh".into(),
                cwd: home,
                cols: 1,
                rows: 1000,
            }
        );
        assert!(
            launch(&spec("", None, 80, 24), &shells)
                .unwrap()
                .cwd
                .is_dir()
        );
        assert_eq!(
            launch(&spec("", None, 80, 24), &[]),
            Err(TerminalError::NoShell)
        );
    }

    #[test]
    fn shells_not_listed_and_missing_or_relative_folders_are_refused() {
        let shells = [shell("/bin/sh", true)];
        let unknown = launch(&spec("/usr/bin/python3", None, 80, 24), &shells).unwrap_err();
        assert!(unknown.to_string().contains("Pick a shell from the list"));
        let missing = launch(
            &spec("/bin/sh", Some("/jolt-no-such-folder"), 80, 24),
            &shells,
        );
        assert!(matches!(missing, Err(TerminalError::MissingFolder { .. })));
        let relative = launch(&spec("/bin/sh", Some("."), 80, 24), &shells);
        assert!(matches!(relative, Err(TerminalError::MissingFolder { .. })));
    }

    #[cfg(unix)]
    #[test]
    fn login_shells_get_dash_l_and_others_do_not() {
        let at = |shell: &str| Launch {
            shell: shell.into(),
            cwd: "/".into(),
            cols: 80,
            rows: 24,
        };
        assert_eq!(command(&at("/bin/zsh")).get_argv(), &["/bin/zsh", "-l"]);
        assert_eq!(command(&at("/usr/bin/nu")).get_argv(), &["/usr/bin/nu"]);
        let built = command(&at("/bin/sh"));
        assert_eq!(built.get_env("TERM").unwrap(), "xterm-256color");
        assert_eq!(built.get_env("COLORTERM").unwrap(), "truecolor");
    }
}
