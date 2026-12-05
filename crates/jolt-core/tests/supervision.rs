//! Supervision tests: runaway loops, floods, and no orphan processes (ADR 0016).
//!
//! Why it exists: BUILD_BRIEF section 6.4 requires that a runaway loop leaves
//! Jolt responsive and recovers well under a second after the timeout, and that
//! no child process outlives a tab or the app. These run on Node.js only; the
//! supervisor does not depend on the runtime.
//! Talks to: the installed Node.js through `common`.

mod common;

use common::{UserDir, collect, command, is_alive, node, request, start};
use jolt_core::harness::RunDir;
use jolt_core::protocol::{Event, Preview, StopReason};
use jolt_core::spare::Spare;
use jolt_core::supervisor::{Next, Runner, RunnerOptions};
use std::time::{Duration, Instant};

/// Code that starts a long-lived grandchild process and reports its pid on line 2.
const GRANDCHILD: &str = "import { spawn } from 'node:child_process';\n\
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });\n\
    __jolt.v(2, 1, child.pid, false);\n\
    setInterval(() => {}, 1000);\n";

fn grandchild_pid(runner: &mut Runner) -> u32 {
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        match runner.next(deadline).unwrap() {
            Next::Event(Event::Value {
                line: 2,
                value: Preview::Number { value },
                ..
            }) => {
                return value.parse().unwrap();
            }
            Next::Event(_) => {}
            other => panic!("no grandchild pid: {other:?}"),
        }
    }
}

fn wait_until_dead(pid: u32) -> bool {
    let deadline = Instant::now() + Duration::from_secs(3);
    while Instant::now() < deadline {
        if !is_alive(pid) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    false
}

#[test]
fn a_runaway_loop_times_out_and_the_next_run_starts_at_once() {
    let user = UserDir::new("runaway");
    let dir = RunDir::create().unwrap();
    let mut spare = Spare::new(command(node(), &dir), RunnerOptions::new(&user.0));
    let looping = dir.write_module(1, "while (true) {}\n").unwrap();
    let mut runner = spare.take().unwrap();
    runner.run(&request(&looping, &user.0)).unwrap();

    let timeout = Duration::from_millis(300);
    let started = Instant::now();
    let next = loop {
        match runner.next(started + timeout).unwrap() {
            Next::Event(Event::RunStarted { .. }) => {}
            other => break other,
        }
    };
    let fired = Instant::now();
    assert_eq!(
        next,
        Next::Deadline,
        "the supervisor must not block on a busy runner"
    );
    assert!(
        fired - started < timeout + Duration::from_millis(100),
        "deadline overshot: {:?}",
        fired - started
    );
    let stopped = runner.stop(StopReason::Timeout { limit_ms: 300 });
    assert!(matches!(
        stopped,
        Event::Stopped {
            reason: StopReason::Timeout { .. },
            ..
        }
    ));

    let quick = dir
        .write_module(2, "__jolt.v(1, 1, 'recovered', false);\n")
        .unwrap();
    let mut next_runner = spare.take().unwrap();
    next_runner.run(&request(&quick, &user.0)).unwrap();
    let events = collect(&mut next_runner, Duration::from_secs(5));
    let recovered = fired.elapsed();
    assert!(
        events.iter().any(|e| matches!(e, Event::Finished { .. })),
        "{events:?}"
    );
    assert!(
        recovered < Duration::from_secs(1),
        "recovery took {recovered:?}"
    );
    println!("recovered {recovered:?} after the timeout fired");
}

#[test]
fn stop_kills_grandchildren() {
    let user = UserDir::new("stop-tree");
    let mut started = start(node(), GRANDCHILD, &user.0, &RunnerOptions::new(&user.0));
    let pid = grandchild_pid(&mut started.runner);
    assert!(is_alive(pid));
    started.runner.stop(StopReason::User);
    assert!(wait_until_dead(pid), "grandchild {pid} outlived Stop");
}

#[test]
fn dropping_a_runner_kills_grandchildren() {
    let user = UserDir::new("drop-tree");
    let mut started = start(node(), GRANDCHILD, &user.0, &RunnerOptions::new(&user.0));
    let pid = grandchild_pid(&mut started.runner);
    drop(started);
    assert!(wait_until_dead(pid), "grandchild {pid} outlived its runner");
}

#[test]
fn a_flood_is_stopped() {
    let user = UserDir::new("flood");
    let mut options = RunnerOptions::new(&user.0);
    options.flood_limit_bytes_per_sec = 64 * 1024;
    let code = "import { writeSync } from 'node:fs';\nwhile (true) writeSync(1, 'x'.repeat(1000) + '\\n');\n";
    let mut started = start(node(), code, &user.0, &options);
    let deadline = Instant::now() + Duration::from_secs(5);
    loop {
        match started.runner.next(deadline).unwrap() {
            Next::Event(Event::Stopped { reason, .. }) => {
                assert_eq!(
                    reason,
                    StopReason::Flood {
                        limit_bytes_per_sec: 64 * 1024
                    }
                );
                break;
            }
            Next::Event(_) => {}
            other => panic!("the flood was not stopped: {other:?}"),
        }
    }
}

/// Jolt killed with SIGKILL cannot clean up; the idle runner must notice and
/// take its process group with it (ADR 0016, rule 6). A shell stands in for Jolt.
#[cfg(unix)]
#[test]
fn a_killed_parent_leaves_no_runner_behind() {
    use std::process::{Command, Stdio};
    let user = UserDir::new("parent");
    let dir = RunDir::create().unwrap();
    let module = dir.write_module(1, GRANDCHILD).unwrap();
    let pids = user.0.join("pids");
    let run = jolt_core::protocol::encode_command(&jolt_core::protocol::Command::Run {
        run_id: 1,
        module_path: module.to_string_lossy().into_owned(),
        base_dir: user.0.to_string_lossy().into_owned(),
        filename: "scratch.js".into(),
        loop_cap: 3,
    });
    std::fs::write(user.0.join("run.json"), run).unwrap();
    // perl's setpgrp makes the runner lead its own process group, as the supervisor does.
    let script = format!(
        "perl -e 'setpgrp(0, 0); exec @ARGV' {node:?} {harness:?} < run.json > out.txt 2>&1 &\n\
         echo $! > {pids:?}\nwait\n",
        node = node().path,
        harness = dir.harness(),
    );
    let mut parent = Command::new("sh")
        .args(["-c", &script])
        .current_dir(&user.0)
        .env("JOLT_FRAME_NONCE", "0123456789abcdef0123456789abcdef")
        .stdin(Stdio::null())
        .spawn()
        .unwrap();
    let deadline = Instant::now() + Duration::from_secs(10);
    let grandchild = loop {
        let out = std::fs::read_to_string(user.0.join("out.txt")).unwrap_or_default();
        if let Some(at) = out.find("\"line\":2,") {
            let rest = &out[at..];
            let value = &rest[rest.find("\"value\":\"").unwrap() + 9..];
            break value[..value.find('"').unwrap()].parse::<u32>().unwrap();
        }
        assert!(
            Instant::now() < deadline,
            "the runner never reported: {out}"
        );
        std::thread::sleep(Duration::from_millis(50));
    };
    let runner: u32 = std::fs::read_to_string(&pids)
        .unwrap()
        .trim()
        .parse()
        .unwrap();
    assert!(is_alive(runner) && is_alive(grandchild));
    parent.kill().unwrap();
    parent.wait().unwrap();
    assert!(
        wait_until_dead(runner),
        "runner {runner} outlived its parent"
    );
    assert!(
        wait_until_dead(grandchild),
        "grandchild {grandchild} outlived its parent"
    );
}

#[test]
fn a_runner_killed_while_it_waits_is_seen_as_exited() {
    // The warm spare checks this before handing a runner to a run.
    let user = UserDir::new("killed");
    let dir = RunDir::create().unwrap();
    let mut runner = Runner::start(command(node(), &dir), &RunnerOptions::new(&user.0)).unwrap();
    assert!(!runner.has_exited());
    runner.stop(StopReason::User);
    let deadline = Instant::now() + Duration::from_secs(5);
    while !runner.has_exited() {
        assert!(Instant::now() < deadline, "the runner never exited");
        std::thread::sleep(Duration::from_millis(10));
    }
}
