//! Keeps one runner started ahead of time, so a run never waits for runtime start-up.
//!
//! Why it exists: each run uses a fresh process (ADR 0013), and starting
//! Node.js or Deno takes tens of milliseconds. The spare is started in the
//! background while the user is still typing, and replaced as soon as it is taken.
//! Talks to: `supervisor` (starts the runners) on a background thread.

use crate::supervisor::{Runner, RunnerOptions, SuperviseError};
use std::process::Command;
use std::thread::{self, JoinHandle};

/// One warm runner for one tab and runtime.
pub struct Spare {
    command: Command,
    options: RunnerOptions,
    next: Option<JoinHandle<Result<Runner, SuperviseError>>>,
}

impl Spare {
    /// Starts the first spare runner in the background.
    pub fn new(command: Command, options: RunnerOptions) -> Spare {
        let mut spare = Spare {
            command,
            options,
            next: None,
        };
        spare.start_next();
        spare
    }

    /// Takes the warm runner, waiting for it if it is still starting, and starts the next one.
    pub fn take(&mut self) -> Result<Runner, SuperviseError> {
        let started = match self.next.take() {
            Some(handle) => handle.join().unwrap_or_else(|_| {
                Err(SuperviseError::NotReady {
                    detail: "the start-up thread panicked".into(),
                })
            }),
            None => Runner::start(copy(&self.command), &self.options),
        };
        // A runner that died while it waited (killed, or its runtime removed) would
        // fail the run with "lost contact"; a fresh one runs it instead.
        let started = match started {
            Ok(mut runner) => {
                if runner.has_exited() {
                    Runner::start(copy(&self.command), &self.options)
                } else {
                    Ok(runner)
                }
            }
            error => error,
        };
        self.start_next();
        started
    }

    fn start_next(&mut self) {
        let command = copy(&self.command);
        let options = self.options.clone();
        self.next = Some(thread::spawn(move || Runner::start(command, &options)));
    }
}

/// `Command` cannot be cloned, so build an equal one from its parts.
fn copy(command: &Command) -> Command {
    let mut copy = Command::new(command.get_program());
    copy.args(command.get_args());
    for (key, value) in command.get_envs() {
        match value {
            Some(value) => copy.env(key, value),
            None => copy.env_remove(key),
        };
    }
    if let Some(dir) = command.get_current_dir() {
        copy.current_dir(dir);
    }
    copy
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn copies_keep_program_arguments_environment_and_folder() {
        let mut original = Command::new("node");
        original
            .args(["a", "b"])
            .env("X", "1")
            .env_remove("Y")
            .current_dir("/tmp");
        let copied = copy(&original);
        assert_eq!(copied.get_program(), "node");
        assert_eq!(copied.get_args().collect::<Vec<_>>(), ["a", "b"]);
        assert_eq!(
            copied.get_envs().collect::<Vec<_>>(),
            original.get_envs().collect::<Vec<_>>()
        );
        assert_eq!(copied.get_current_dir(), original.get_current_dir());
    }
}
