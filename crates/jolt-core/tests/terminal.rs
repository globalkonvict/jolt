//! Terminal tests: a real shell in a real pseudo-terminal (macOS and Linux).
//!
//! Why it exists: the terminal panel's backend must start the shell, carry
//! typed input and output both ways, follow resizes and report the exit code.
//! These check that end to end with `/bin/sh`, which every Unix has.
//! Talks to: `/bin/sh` through `jolt_core::terminal::Terminals`.
#![cfg(unix)]

use jolt_core::terminal::{
    Shell, TerminalError, TerminalEvent, TerminalSink, TerminalSpec, Terminals,
};
use std::sync::mpsc::{Receiver, channel};
use std::time::{Duration, Instant};

/// Long enough for a slow login profile, short enough that a broken test fails rather than hangs.
const WAIT: Duration = Duration::from_secs(15);

fn sh() -> Vec<Shell> {
    vec![Shell {
        name: "sh".into(),
        path: "/bin/sh".into(),
        default: true,
    }]
}

fn spec(shell: &str, cwd: Option<&str>) -> TerminalSpec {
    TerminalSpec {
        shell: shell.into(),
        cwd: cwd.map(Into::into),
        cols: 80,
        rows: 24,
    }
}

/// Opens `/bin/sh` and returns its id and the events it sends.
fn open(terminals: &Terminals) -> (u32, Receiver<TerminalEvent>) {
    let (events, received) = channel();
    let sink = Box::new(move |event| {
        let _ = events.send(event);
    });
    let id = terminals.open(&spec("/bin/sh", None), &sh(), sink).unwrap();
    (id, received)
}

/// Reads output until it contains `want`; panics with what arrived after `WAIT`.
fn output_until(events: &Receiver<TerminalEvent>, want: &str) {
    let deadline = Instant::now() + WAIT;
    let mut seen = String::new();
    while !seen.contains(want) {
        let left = deadline.saturating_duration_since(Instant::now());
        match events.recv_timeout(left) {
            Ok(TerminalEvent::Output { data }) => seen.push_str(&data),
            other => panic!("waiting for {want:?}, got {other:?} after output {seen:?}"),
        }
    }
}

/// Skips output until the exit event, and returns its code.
fn exit_code(events: &Receiver<TerminalEvent>) -> Option<i32> {
    let deadline = Instant::now() + WAIT;
    loop {
        let left = deadline.saturating_duration_since(Instant::now());
        match events.recv_timeout(left) {
            Ok(TerminalEvent::Output { .. }) => {}
            Ok(TerminalEvent::Exit { code }) => return code,
            Err(error) => panic!("no exit event: {error}"),
        }
    }
}

#[test]
fn a_shell_runs_commands_and_reports_its_exit_code() {
    let terminals = Terminals::default();
    let (id, events) = open(&terminals);
    // The echoed command line holds `$((1+1))`, so only the shell's answer contains `jolt-2`.
    terminals.write(id, "echo jolt-$((1+1))\n").unwrap();
    output_until(&events, "jolt-2");
    terminals.write(id, "exit 3\n").unwrap();
    assert_eq!(exit_code(&events), Some(3));
    // Exit comes once, and nothing follows it.
    assert!(events.recv_timeout(Duration::from_millis(300)).is_err());
    terminals.close(id);
}

#[test]
fn a_resize_reaches_the_shell() {
    let terminals = Terminals::default();
    let (id, events) = open(&terminals);
    terminals.resize(id, 123, 45).unwrap();
    terminals.write(id, "stty size\n").unwrap();
    output_until(&events, "45 123");
    terminals.close(id);
    // Closing ends the shell, so its exit arrives.
    exit_code(&events);
}

#[test]
fn unknown_shells_and_missing_folders_are_refused() {
    let terminals = Terminals::default();
    let ignore = || -> TerminalSink { Box::new(|_| {}) };
    let unknown = terminals.open(&spec("/bin/bash-not-listed", None), &sh(), ignore());
    assert_eq!(
        unknown,
        Err(TerminalError::UnknownShell {
            path: "/bin/bash-not-listed".into()
        })
    );
    let missing = terminals.open(&spec("", Some("/jolt-no-such-folder")), &sh(), ignore());
    let message = missing.unwrap_err().to_string();
    assert!(message.contains("does not exist"), "{message}");
}

#[test]
fn closing_or_writing_to_an_unknown_id_is_harmless() {
    let terminals = Terminals::default();
    terminals.close(4242);
    assert_eq!(
        terminals.write(4242, "ls\n"),
        Err(TerminalError::Closed { id: 4242 })
    );
    assert!(terminals.resize(4242, 80, 24).is_err());
}
