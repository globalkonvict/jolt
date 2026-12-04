//! Helpers shared by the integration tests that run real runtimes.
//!
//! Why it exists: the conformance and supervision suites start the same
//! harness the same way; this keeps that in one place.
//! Talks to: `jolt_core::runtimes` (detection), `harness`, `supervisor`.
#![allow(dead_code)] // Each test file uses a different subset.

use jolt_core::harness::RunDir;
use jolt_core::protocol::Event;
use jolt_core::runtimes::{self, DetectOptions, Grant, Installed, detect, preferred};
use jolt_core::supervisor::{Next, RunRequest, Runner, RunnerOptions};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::{Duration, Instant};

/// Every runtime on this machine, detected once per test binary.
pub fn installed() -> &'static [Installed] {
    static FOUND: OnceLock<Vec<Installed>> = OnceLock::new();
    FOUND.get_or_init(|| detect(&DetectOptions::default()))
}

/// The runtimes a suite runs on: the one named by `JOLT_TEST_RUNTIME` (the
/// per-runtime rows of `pnpm verify`), or every supported runtime found.
/// A missing runtime prints a SKIPPED line; Node.js is required.
pub fn runtimes_under_test() -> Vec<&'static Installed> {
    let wanted: Vec<String> = match std::env::var("JOLT_TEST_RUNTIME") {
        Ok(id) => vec![id],
        Err(_) => runtimes::registry()
            .iter()
            .map(|a| a.id().to_string())
            .collect(),
    };
    let mut found = Vec::new();
    for id in wanted {
        match preferred(installed(), &id) {
            Some(runtime) => found.push(runtime),
            None if id == "node" => panic!("Node.js 22.12 or newer is required for these tests"),
            None => println!("SKIPPED {id}: not installed"),
        }
    }
    found
}

/// The installed Node.js; the supervision tests need only one runtime.
pub fn node() -> &'static Installed {
    preferred(installed(), "node").expect("Node.js 22.12 or newer is required for these tests")
}

/// The command that starts the harness in `dir` on `runtime`.
pub fn command(runtime: &Installed, dir: &RunDir) -> Command {
    runtimes::adapter(runtime.id)
        .expect("detected runtimes have adapters")
        .run_command(&runtime.path, &dir.harness(), &Grant::all())
}

/// A started runner, its private folder, and the run it was given.
pub struct Started {
    pub runner: Runner,
    pub dir: RunDir,
    pub module: PathBuf,
}

/// Starts a runner on `runtime` and sends it `code` as run 1 with user folder `base_dir`.
pub fn start(runtime: &Installed, code: &str, base_dir: &Path, options: &RunnerOptions) -> Started {
    let dir = RunDir::create().unwrap();
    let module = dir.write_module(1, code).unwrap();
    let mut runner = Runner::start(command(runtime, &dir), options).unwrap();
    runner.run(&request(&module, base_dir)).unwrap();
    Started {
        runner,
        dir,
        module,
    }
}

/// The run request the tests use: run 1, file `scratch.js`, loop cap 3.
pub fn request(module: &Path, base_dir: &Path) -> RunRequest {
    RunRequest {
        run_id: 1,
        module_path: module.to_path_buf(),
        base_dir: base_dir.to_path_buf(),
        filename: "scratch.js".into(),
        loop_cap: 3,
    }
}

/// Runs `code` to completion the way the CLI does (input closed after
/// `finished`) and returns every event.
pub fn run_code(runtime: &Installed, code: &str, base_dir: &Path) -> Vec<Event> {
    let mut started = start(runtime, code, base_dir, &RunnerOptions::new(base_dir));
    collect(&mut started.runner, Duration::from_secs(15))
}

/// Collects events until the runner exits, closing its input after `finished`.
pub fn collect(runner: &mut Runner, limit: Duration) -> Vec<Event> {
    let deadline = Instant::now() + limit;
    let mut events = Vec::new();
    loop {
        match runner.next(deadline).unwrap() {
            Next::Event(event) => {
                if matches!(event, Event::Finished { .. }) {
                    runner.close_input();
                }
                events.push(event);
            }
            Next::Exited { .. } => return events,
            Next::Deadline => panic!("no exit within {limit:?}; events so far: {events:#?}"),
        }
    }
}

/// A fresh empty folder for user files, removed when dropped.
pub struct UserDir(pub PathBuf);

impl UserDir {
    pub fn new(name: &str) -> UserDir {
        let dir = std::env::temp_dir().join(format!("jolt-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        UserDir(dir.canonicalize().unwrap())
    }
}

impl Drop for UserDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Whether a process id is alive (Linux and macOS: `kill -0`; Windows: `tasklist`).
pub fn is_alive(pid: u32) -> bool {
    if cfg!(windows) {
        let out = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {pid}"), "/NH"])
            .output()
            .unwrap();
        String::from_utf8_lossy(&out.stdout).contains(&pid.to_string())
    } else {
        Command::new("kill")
            .args(["-0", &pid.to_string()])
            .status()
            .is_ok_and(|s| s.success())
    }
}
