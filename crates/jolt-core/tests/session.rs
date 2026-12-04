//! Session tests: the desktop app's run loop on a real runtime.
//!
//! Why it exists: the app's guarantees (BUILD_BRIEF sections 6.1 and 6.4) live in
//! `session`: a newer run stops the older one, positions point at the user's
//! lines, a runaway loop times out and the next run starts at once, truncated
//! values expand, and closing a tab or the app leaves no process behind.
//! Talks to: the installed Node.js through `common`.

mod common;

use common::{UserDir, installed, is_alive, node};
use jolt_core::packages::PackageFolder;
use jolt_core::protocol::{Event, Preview, StopReason};
use jolt_core::runtimes::{Permissions, preferred};
use jolt_core::session::{EnvVars, RunSpec, RunStart, Session, Sink};
use std::sync::Arc;
use std::sync::mpsc::{Receiver, channel};
use std::time::{Duration, Instant};

fn session() -> Session {
    let data = std::env::temp_dir().join("jolt-session-test");
    Session::new(vec![node().clone()], PackageFolder::open(&data).unwrap()).unwrap()
}

fn spec(tab: &str, code: &str, folder: &UserDir) -> RunSpec {
    RunSpec {
        tab: tab.into(),
        code: code.into(),
        filename: "scratch.ts".into(),
        folder: Some(folder.0.to_string_lossy().into_owned()),
        runtime: "node".into(),
        runtime_path: node().path.to_string_lossy().into_owned(),
        logpoints: vec![],
        timeout_ms: 5_000,
        loop_cap: 10,
        env: EnvVars::default(),
        permissions: Permissions::ALL,
        instrument: true,
    }
}

fn sink() -> (Sink, Receiver<Event>) {
    let (sender, receiver) = channel();
    let sender = std::sync::Mutex::new(sender);
    let sink: Sink = Arc::new(move |event| {
        let _ = sender.lock().unwrap().send(event);
    });
    (sink, receiver)
}

fn started(start: RunStart) -> u32 {
    match start {
        RunStart::Started { run_id, .. } => run_id,
        other => panic!("expected the run to start, got {other:?}"),
    }
}

/// Events until one matches `done`, or panics after ten seconds.
fn until(events: &Receiver<Event>, done: impl Fn(&Event) -> bool) -> Vec<Event> {
    let deadline = Instant::now() + Duration::from_secs(10);
    let mut seen = Vec::new();
    while Instant::now() < deadline {
        if let Ok(event) = events.recv_timeout(Duration::from_millis(50)) {
            let stop = done(&event);
            seen.push(event);
            if stop {
                return seen;
            }
        }
    }
    panic!("no matching event within 10 s; saw {seen:#?}");
}

fn is_finished(event: &Event) -> bool {
    matches!(event, Event::Finished { .. })
}

#[test]
fn values_console_and_errors_point_at_the_users_lines() {
    let user = UserDir::new("session-lines");
    let mut session = session();
    let (sink, events) = sink();
    let code = "const a: number = 1 + 1\na\nconsole.log('hi')\nthrow new Error('boom')\n";
    let run_id = started(session.run(&spec("t", code, &user), sink).unwrap());
    let seen = until(&events, is_finished);
    assert!(seen.iter().all(|e| run_id_of(e) == Some(run_id)));
    assert!(seen.iter().any(|e| matches!(e, Event::Value { line: 2, value: Preview::Number { value }, .. } if value == "2")));
    assert!(
        seen.iter()
            .any(|e| matches!(e, Event::Console { line: Some(3), .. }))
    );
    let error = seen.iter().find_map(|e| match e {
        Event::Error { error, .. } => Some(error),
        _ => None,
    });
    let error = error.expect("an error event");
    assert_eq!((error.line, error.column), (Some(4), Some(7)));
    let stack = error.stack.as_deref().unwrap_or("");
    // The user's file, at its real position, with nothing of how Jolt ran it.
    assert!(
        stack.contains("(scratch.ts:4:7)") || stack.contains(" scratch.ts:4:7"),
        "{stack}"
    );
    assert!(
        !stack.contains("harness.mjs") && !stack.contains("jolt-"),
        "{stack}"
    );
}

#[test]
fn an_uninstrumented_run_reports_only_what_it_reports_itself() {
    let user = UserDir::new("session-plain");
    let mut session = session();
    let (sink, events) = sink();
    let mut run = spec(
        "t",
        "const a: number = 20\na + 1\n__jolt.v(3, 1, a + 2, true)\n",
        &user,
    );
    run.instrument = false;
    started(session.run(&run, sink).unwrap());
    let seen = until(&events, is_finished);
    let lines: Vec<(u32, String)> = seen
        .iter()
        .filter_map(|e| match e {
            Event::Value {
                line,
                value: Preview::Number { value },
                ..
            } => Some((*line, value.clone())),
            _ => None,
        })
        .collect();
    assert_eq!(lines, vec![(3, "22".to_string())]);
}

#[test]
fn environment_variables_reach_the_code_and_a_change_restarts_the_runner() {
    let user = UserDir::new("session-env");
    let mut session = session();
    let mut values = Vec::new();
    for value in ["one", "two"] {
        let mut run = spec("t", "process.env.JOLT_TEST_VALUE\n", &user);
        run.env = EnvVars(vec![("JOLT_TEST_VALUE".into(), value.into())]);
        let (sink, events) = sink();
        started(session.run(&run, sink).unwrap());
        let seen = until(&events, is_finished);
        values.extend(seen.into_iter().filter_map(|e| match e {
            Event::Value {
                value: Preview::String { value, .. },
                ..
            } => Some(value),
            _ => None,
        }));
    }
    assert_eq!(values, ["one", "two"]);
}

#[test]
fn a_newer_run_stops_the_older_one_and_gets_a_higher_id() {
    let user = UserDir::new("session-newer");
    let mut session = session();
    let (first_sink, first) = sink();
    let old = started(
        session
            .run(
                &spec("t", "setInterval(() => {}, 1000)\n", &user),
                first_sink,
            )
            .unwrap(),
    );
    until(&first, is_finished);
    let (second_sink, second) = sink();
    let new = started(
        session
            .run(&spec("t", "40 + 2\n", &user), second_sink)
            .unwrap(),
    );
    assert!(new > old);
    let stopped = until(&first, |e| matches!(e, Event::Stopped { .. }));
    assert!(
        matches!(stopped.last(), Some(Event::Stopped { run_id, reason: StopReason::User }) if *run_id == old)
    );
    until(&second, is_finished);
}

#[test]
fn a_runaway_loop_times_out_and_the_tab_runs_again_at_once() {
    let user = UserDir::new("session-runaway");
    let mut session = session();
    let (sink_one, one) = sink();
    let mut looping = spec("t", "while (true) {}\n", &user);
    looping.timeout_ms = 300;
    started(session.run(&looping, sink_one).unwrap());
    let seen = until(&one, |e| matches!(e, Event::Stopped { .. }));
    assert!(matches!(
        seen.last(),
        Some(Event::Stopped {
            reason: StopReason::Timeout { limit_ms: 300 },
            ..
        })
    ));
    let (sink_two, two) = sink();
    let begun = Instant::now();
    started(session.run(&spec("t", "1\n", &user), sink_two).unwrap());
    until(&two, is_finished);
    assert!(
        begun.elapsed() < Duration::from_secs(1),
        "took {:?}",
        begun.elapsed()
    );
}

#[test]
fn truncated_values_expand_while_the_run_lives() {
    let user = UserDir::new("session-expand");
    let mut session = session();
    let (sink, events) = sink();
    let code = "Array.from({ length: 150 }, (_, i) => i)\n";
    let t0 = Instant::now();
    let run_id = started(session.run(&spec("t", code, &user), sink).unwrap());
    eprintln!("started {:?}", t0.elapsed());
    let seen = until(&events, is_finished);
    eprintln!("finished {:?}", t0.elapsed());
    let handle = seen.iter().find_map(|e| match e {
        Event::Value {
            value: Preview::Array {
                handle: Some(h), ..
            },
            ..
        } => Some(*h),
        _ => None,
    });
    session
        .expand("t", run_id, handle.expect("a handle"))
        .unwrap();
    let reply = until(&events, |e| matches!(e, Event::Expanded { .. }));
    assert!(matches!(
        reply.last(),
        Some(Event::Expanded {
            value: Preview::Array { length: 150, .. },
            ..
        })
    ));
    assert!(session.expand("t", run_id + 1, 1).is_err());
    eprintln!("expanded {:?}", t0.elapsed());
    drop(session);
    eprintln!("dropped {:?}", t0.elapsed());
}

#[test]
fn closing_a_tab_or_the_session_leaves_no_runner_behind() {
    let user = UserDir::new("session-close");
    let mut session = session();
    let code = "process.pid //?\nsetInterval(() => {}, 1000)\n";
    let mut pids = Vec::new();
    for tab in ["a", "b"] {
        let (sink, events) = sink();
        started(session.run(&spec(tab, code, &user), sink).unwrap());
        let seen = until(&events, |e| matches!(e, Event::Value { .. }));
        let Some(Event::Value {
            value: Preview::Number { value },
            ..
        }) = seen.last()
        else {
            panic!("expected a pid, got {seen:#?}");
        };
        pids.push(value.parse::<u32>().unwrap());
    }
    session.close_tab("a");
    drop(session);
    for pid in pids {
        let deadline = Instant::now() + Duration::from_secs(3);
        while is_alive(pid) && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(50));
        }
        assert!(!is_alive(pid), "runner {pid} outlived its tab");
    }
}

#[test]
fn deno_runs_with_permissions_taken_away_and_its_runner_survives() {
    let Some(deno) = preferred(installed(), "deno") else {
        eprintln!("Deno is not installed; skipping the permission test");
        return;
    };
    let user = UserDir::new("session-deno");
    let data = std::env::temp_dir().join("jolt-session-deno");
    let mut session =
        Session::new(vec![deno.clone()], PackageFolder::open(&data).unwrap()).unwrap();
    let (sink, events) = sink();
    let mut run = spec("t", "", &user);
    run.runtime = "deno".into();
    run.runtime_path = deno.path.to_string_lossy().into_owned();
    // A dead proxy, so a remote import that Deno did allow fails without reaching the network.
    run.env = EnvVars(vec![
        ("SECRET_NAME".into(), "x".into()),
        ("HTTPS_PROXY".into(), "http://127.0.0.1:9".into()),
    ]);
    run.permissions = Permissions {
        read: false,
        env: false,
        net: false,
        run: false,
        import: false,
        ..Permissions::ALL
    };
    // Each line reports the name of what it threw. The wait outlasts the
    // harness's 250 ms parent check, which must not mistake "may not ask" for "gone".
    run.code = [
        "const tryIt = (f: () => unknown) => { try { f(); return 'allowed'; } catch (e) { return (e as Error).name; } }",
        "tryIt(() => Deno.readTextFileSync('/etc/hosts'))",
        "tryIt(() => Deno.env.get('SECRET_NAME'))",
        "tryIt(() => new Deno.Command('true').outputSync())",
        "await new Promise((r) => setTimeout(r, 600))",
        "'still here'",
        // esm.sh is one of the hosts Deno allows by default.
        "await import('https://esm.sh/is-number@7').then(() => 'allowed', (e) => /Requires import access/.test(String(e)) ? 'refused' : String(e))",
    ]
    .join("\n");
    started(session.run(&run, sink).unwrap());
    let seen = until(&events, is_finished);
    let text = |line: u32| {
        seen.iter().find_map(|e| match e {
            Event::Value {
                line: l,
                value: Preview::String { value, .. },
                ..
            } if *l == line => Some(value.clone()),
            _ => None,
        })
    };
    for line in [2, 3, 4] {
        assert_eq!(
            text(line).as_deref(),
            Some("NotCapable"),
            "line {line}: {seen:?}"
        );
    }
    assert_eq!(text(6).as_deref(), Some("still here"), "{seen:?}");
    assert_eq!(text(7).as_deref(), Some("refused"), "{seen:?}");
}

fn run_id_of(event: &Event) -> Option<u32> {
    match event {
        Event::RunStarted { run_id }
        | Event::Value { run_id, .. }
        | Event::Console { run_id, .. }
        | Event::Error { run_id, .. }
        | Event::Expanded { run_id, .. }
        | Event::Finished { run_id, .. }
        | Event::Output { run_id, .. }
        | Event::Stopped { run_id, .. } => Some(*run_id),
        Event::Ready { .. } => None,
    }
}
