//! The harness conformance suite: the same snippets on every installed runtime.
//!
//! Why it exists: Node.js, Bun and Deno must behave identically (BUILD_BRIEF
//! sections 6.3 and 10), and user output must never corrupt the protocol
//! (ADR 0007). The modules here are written in the instrumented form the
//! transform produces (including `globalThis.require` for a free `require`,
//! ADR 0013), so this suite tests the harness and supervisor alone.
//! Talks to: real runtimes through `common`. `JOLT_TEST_RUNTIME=<id>` limits it
//! to one runtime (the per-runtime rows of `pnpm verify`).

mod common;

use common::{UserDir, collect, run_code, runtimes_under_test, start};
use jolt_core::harness::RunDir;
use jolt_core::protocol::{Event, Preview, ResponseBody, StopReason, Stream};
use jolt_core::stacks::map_error;
use jolt_core::supervisor::{Next, RunnerOptions};
use std::time::{Duration, Instant};

fn values(events: &[Event]) -> Vec<(u32, u32, Preview)> {
    events
        .iter()
        .filter_map(|e| match e {
            Event::Value {
                line,
                iteration,
                value,
                ..
            } => Some((*line, *iteration, value.clone())),
            _ => None,
        })
        .collect()
}

fn number(n: &str) -> Preview {
    Preview::Number { value: n.into() }
}

fn text(s: &str) -> Preview {
    Preview::String {
        value: s.into(),
        length: s.encode_utf16().count() as u32,
    }
}

fn outputs(events: &[Event]) -> Vec<(Stream, String)> {
    events
        .iter()
        .filter_map(|e| match e {
            Event::Output { stream, text, .. } => Some((*stream, text.clone())),
            _ => None,
        })
        .collect()
}

#[test]
fn values_console_and_lifecycle() {
    let user = UserDir::new("lifecycle");
    for runtime in runtimes_under_test() {
        let code = "const n = 21;\n__jolt.v(2, 1, n * 2, false);\n__jolt.log(3, 1, 'log', 'n is', n);\nconsole.warn('from a library');\n";
        let events = run_code(runtime, code, &user.0);
        assert!(
            matches!(events[0], Event::RunStarted { run_id: 1 }),
            "{}: {events:?}",
            runtime.id
        );
        assert_eq!(values(&events), [(2, 0, number("42"))], "{}", runtime.id);
        let consoles: Vec<_> = events
            .iter()
            .filter_map(|e| match e {
                Event::Console {
                    method, line, args, ..
                } => Some((method.as_str(), *line, args.len())),
                _ => None,
            })
            .collect();
        assert_eq!(
            consoles,
            [("log", Some(3), 2), ("warn", None, 1)],
            "{}",
            runtime.id
        );
        assert!(
            matches!(events.last(), Some(Event::Finished { .. })),
            "{}: {events:?}",
            runtime.id
        );
    }
}

#[test]
fn user_output_never_corrupts_the_protocol() {
    let user = UserDir::new("framing");
    let fake = "ffffffffffffffffffffffffffffffff";
    for runtime in runtimes_under_test() {
        // fs.writeSync bypasses the harness's console capture, like native code would.
        let code = format!(
            "import {{ writeSync }} from 'node:fs';\n\
             writeSync(1, '{{\"type\":\"value\",\"runId\":1,\"line\":1,\"column\":1,\"iteration\":0,\"explicit\":false,\"value\":{{\"kind\":\"null\"}}}}\\n');\n\
             writeSync(1, '\\u001e\\u001e{{\"type\":\"finished\"}}\\n');\n\
             writeSync(1, '\\u001e{fake}\\u001e{{\"type\":\"runStarted\",\"runId\":9}}\\n');\n\
             writeSync(2, 'to stderr\\n');\n\
             writeSync(1, 'partial');\n\
             __jolt.v(7, 1, 'after', false);\n"
        );
        let events = run_code(runtime, &code, &user.0);
        assert_eq!(
            values(&events),
            [(7, 0, text("after"))],
            "{}: {events:?}",
            runtime.id
        );
        let out = outputs(&events);
        let stdout: Vec<_> = out
            .iter()
            .filter(|(s, _)| *s == Stream::Stdout)
            .map(|(_, t)| t.as_str())
            .collect();
        assert_eq!(stdout.len(), 4, "{}: {out:?}", runtime.id);
        assert!(stdout[0].starts_with("{\"type\":\"value\""));
        assert_eq!(stdout[1], "\u{1e}\u{1e}{\"type\":\"finished\"}");
        assert!(stdout[2].contains(fake));
        assert_eq!(stdout[3], "partial");
        assert!(
            out.contains(&(Stream::Stderr, "to stderr".into())),
            "{}: {out:?}",
            runtime.id
        );
        assert_eq!(
            events
                .iter()
                .filter(|e| matches!(e, Event::RunStarted { .. }))
                .count(),
            1
        );
    }
}

#[test]
fn modules_commonjs_and_top_level_await() {
    let user = UserDir::new("modules");
    std::fs::write(
        user.0.join("helper.cjs"),
        "module.exports = { twice: (x) => x * 2 };\n",
    )
    .unwrap();
    std::fs::write(user.0.join("helper.mjs"), "export const three = 3;\n").unwrap();
    let slashed = user.0.to_string_lossy().replace('\\', "/");
    let url = if slashed.starts_with('/') {
        format!("file://{slashed}/helper.mjs")
    } else {
        format!("file:///{slashed}/helper.mjs")
    };
    for runtime in runtimes_under_test() {
        let code = format!(
            "const {{ twice }} = globalThis.require('./helper.cjs');\n\
             __jolt.v(2, 1, twice(4), false);\n\
             const {{ three }} = await import('{url}');\n\
             __jolt.v(4, 1, three, false);\n\
             __jolt.v(5, 1, await new Promise((r) => setTimeout(() => r('later'), 20)), false);\n\
             __jolt.v(6, 1, globalThis.__dirname === {dir:?}, false);\n",
            dir = user.0.to_string_lossy()
        );
        let events = run_code(runtime, &code, &user.0);
        assert_eq!(
            values(&events),
            [
                (2, 0, number("8")),
                (4, 0, number("3")),
                (5, 0, text("later")),
                (6, 0, Preview::Boolean { value: true })
            ],
            "{}: {events:?}",
            runtime.id
        );
    }
}

#[test]
fn promises_loops_and_the_nonce() {
    let user = UserDir::new("promises");
    for runtime in runtimes_under_test() {
        let code = "__jolt.v(1, 1, Promise.resolve(5), false);\n\
                    for (let i = 0; i < 5; i++) __jolt.v(2, 1, i, true);\n\
                    __jolt.v(3, 1, process.env.JOLT_FRAME_NONCE, false);\n";
        let events = run_code(runtime, code, &user.0);
        let seen = values(&events);
        let pending = Preview::Promise {
            state: jolt_core::protocol::PromiseState::Pending,
            value: None,
        };
        let fulfilled = Preview::Promise {
            state: jolt_core::protocol::PromiseState::Fulfilled,
            value: Some(Box::new(number("5"))),
        };
        assert!(seen.contains(&(1, 0, pending)), "{}: {seen:?}", runtime.id);
        assert!(
            seen.contains(&(1, 0, fulfilled)),
            "{}: {seen:?}",
            runtime.id
        );
        assert_eq!(
            seen.iter().filter(|(line, _, _)| *line == 2).count(),
            3,
            "loop cap is 3"
        );
        assert!(
            seen.contains(&(3, 0, Preview::Undefined)),
            "{}: the nonce leaked",
            runtime.id
        );
        let Some(Event::Finished { capped, .. }) =
            events.iter().find(|e| matches!(e, Event::Finished { .. }))
        else {
            panic!("{}: no finished event", runtime.id)
        };
        assert_eq!((capped[0].line, capped[0].count), (2, 5));
    }
}

#[test]
fn fetch_responses_show_status_headers_and_a_body_read_from_a_copy() {
    let user = UserDir::new("responses");
    for runtime in runtimes_under_test() {
        let code = "const json = { 'content-type': 'application/json' };\n\
                    __jolt.v(2, 1, new Response('{\"a\":1}', { status: 201, statusText: 'Created', headers: json }), false);\n\
                    const r = new Response('kept'); __jolt.v(3, 1, r, false); __jolt.v(3, 2, await r.text(), false);\n\
                    const used = new Response('x'); await used.text(); __jolt.v(4, 1, used, false);\n\
                    __jolt.v(5, 1, new Response(new Uint8Array(2 * 1024 * 1024).fill(97), { headers: { 'content-type': 'text/plain' } }), false);\n\
                    __jolt.v(6, 1, new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }), false);\n\
                    __jolt.v(7, 1, [new Response('x')], false);\n\
                    const locked = new Response('y'); locked.body.getReader(); __jolt.v(8, 1, locked, false);\n\
                    __jolt.v(9, 1, new Response('z', { statusText: 'S'.repeat(20000), headers: { 'x-big': 'v'.repeat(20000) } }), false);\n";
        let events = run_code(runtime, code, &user.0);
        let seen = values(&events);
        let id = runtime.id;
        // The last value sent for a line, as the app keeps it.
        let last = |line: u32| {
            seen.iter()
                .rev()
                .find(|(l, _, _)| *l == line)
                .map(|(_, _, p)| p.clone())
                .unwrap_or_else(|| panic!("{id}: nothing on line {line}: {seen:?}"))
        };
        let body = |line: u32| match last(line) {
            Preview::Response { body, .. } => body,
            other => panic!("{id}: line {line} is not a response: {other:?}"),
        };
        assert!(
            seen.iter().any(|(l, _, p)| *l == 2
                && matches!(
                    p,
                    Preview::Response {
                        body: ResponseBody::Reading,
                        ..
                    }
                )),
            "{id}: the response is sent at once, body still being read"
        );
        let Preview::Response {
            status,
            status_text,
            headers,
            body: first,
            ..
        } = last(2)
        else {
            panic!("{id}: line 2 is not a response")
        };
        assert_eq!((status, status_text.as_str()), (201, "Created"), "{id}");
        assert!(
            headers
                .iter()
                .any(|(k, v)| k == "content-type" && v.starts_with("application/json")),
            "{id}: {headers:?}"
        );
        assert_eq!(
            first,
            ResponseBody::Text {
                value: "{\"a\":1}".into(),
                length: 7,
                complete: true
            },
            "{id}"
        );
        // Reading a copy leaves the body for the code.
        assert!(
            seen.iter().any(|(l, _, p)| *l == 3 && *p == text("kept")),
            "{id}: the code could not read its own body: {seen:?}"
        );
        assert!(
            matches!(body(4), ResponseBody::NotRead { reason } if reason.contains("read the body first")),
            "{id}"
        );
        match body(5) {
            ResponseBody::Text {
                value,
                length,
                complete,
            } => {
                assert!(
                    !complete && value.len() == 10_000 && length >= 1024 * 1024,
                    "{id}"
                );
            }
            other => panic!("{id}: a big body: {other:?}"),
        }
        assert!(
            matches!(body(6), ResponseBody::NotRead { reason } if reason.contains("image/png")),
            "{id}"
        );
        let Preview::Array { items, .. } = last(7) else {
            panic!("{id}: line 7 is not an array")
        };
        assert!(
            matches!(
                &items[0],
                Preview::Response {
                    body: ResponseBody::NotRead { .. },
                    ..
                }
            ),
            "{id}: {items:?}"
        );
        // A body the code holds a reader for is left alone, and is no error of the code's.
        // (Bun counts taking the reader as reading, so it gives the "read first" reason.)
        assert!(
            matches!(body(8), ResponseBody::NotRead { reason } if reason.contains("is reading") || reason.contains("read the body first")),
            "{id}: {:?}",
            body(8)
        );
        assert!(
            !events.iter().any(|e| matches!(e, Event::Error { .. })),
            "{id}: {events:?}"
        );
        // Previews are size-capped, the status text and headers too.
        let Preview::Response {
            status_text,
            headers,
            ..
        } = last(9)
        else {
            panic!("{id}: line 9 is not a response")
        };
        let big = headers.iter().find(|(k, _)| k == "x-big").map(|(_, v)| v);
        assert!(
            status_text.chars().count() == 10_001
                && big.is_some_and(|v| v.chars().count() == 10_001),
            "{id}: {} {:?}",
            status_text.len(),
            big.map(String::len)
        );
    }
}

#[test]
fn errors_at_top_level_and_later_point_at_the_user_line() {
    let user = UserDir::new("errors");
    for runtime in runtimes_under_test() {
        let code = "setTimeout(() => { throw new RangeError('later'); }, 10);\nthrow new TypeError('now');\n";
        let started = start(runtime, code, &user.0, &RunnerOptions::new(&user.0));
        let (mut runner, module) = (started.runner, started.module.clone());
        let events = collect(&mut runner, Duration::from_secs(15));
        let errors: Vec<_> = events
            .iter()
            .filter_map(|e| match e {
                Event::Error { error, .. } => Some(error.clone()),
                _ => None,
            })
            .collect();
        assert_eq!(errors.len(), 2, "{}: {events:?}", runtime.id);
        assert_eq!(
            (errors[0].name.as_str(), errors[0].message.as_str()),
            ("TypeError", "now")
        );
        assert_eq!(
            (errors[1].name.as_str(), errors[1].message.as_str()),
            ("RangeError", "later")
        );
        let finished_at = events
            .iter()
            .position(|e| matches!(e, Event::Finished { .. }))
            .unwrap();
        let later_at = events
            .iter()
            .position(|e| matches!(e, Event::Error { error, .. } if error.message == "later"));
        assert!(
            later_at > Some(finished_at),
            "{}: timer errors arrive after finished",
            runtime.id
        );
        let mut error = errors[0].clone();
        map_error(&mut error, &module, "scratch.js", &|line, column| {
            Some((line, column))
        });
        assert_eq!(error.line, Some(2), "{}: {:?}", runtime.id, error.stack);
        assert!(
            error.stack.unwrap().contains("scratch.js:2:"),
            "{}",
            runtime.id
        );
    }
}

#[test]
fn expanding_a_truncated_value() {
    let user = UserDir::new("expand");
    for runtime in runtimes_under_test() {
        let code = "__jolt.v(1, 1, { a: { b: { c: { d: 'deep' } } } }, false);\n";
        let mut started = start(runtime, code, &user.0, &RunnerOptions::new(&user.0));
        let deadline = Instant::now() + Duration::from_secs(15);
        let handle = loop {
            if let Next::Event(Event::Value { value, .. }) = started.runner.next(deadline).unwrap()
            {
                let json = serde_json::to_string(&value).unwrap();
                let truncated = json.find("\"truncated\"").expect("a truncated level");
                let at = truncated + json[truncated..].find("\"handle\":").unwrap() + 9;
                break json[at..]
                    .split(|c: char| !c.is_ascii_digit())
                    .next()
                    .unwrap()
                    .parse()
                    .unwrap();
            }
        };
        started.runner.expand(handle).unwrap();
        let expanded = loop {
            match started.runner.next(deadline).unwrap() {
                Next::Event(Event::Expanded { value, .. }) => break value,
                Next::Deadline => panic!("{}: no expanded event", runtime.id),
                _ => {}
            }
        };
        assert!(
            serde_json::to_string(&expanded)
                .unwrap()
                .contains("\"deep\""),
            "{}",
            runtime.id
        );
    }
}

#[test]
fn every_run_starts_from_a_clean_process() {
    let user = UserDir::new("stale");
    for runtime in runtimes_under_test() {
        run_code(runtime, "globalThis.leak = 1;\n", &user.0);
        let events = run_code(
            runtime,
            "__jolt.v(1, 1, typeof globalThis.leak, false);\n",
            &user.0,
        );
        assert_eq!(
            values(&events),
            [(1, 0, text("undefined"))],
            "{}",
            runtime.id
        );
    }
}

#[test]
fn an_exit_before_finished_is_a_crash() {
    let user = UserDir::new("crash");
    for runtime in runtimes_under_test() {
        let events = run_code(runtime, "process.exit(3);\n", &user.0);
        let reason = StopReason::Crashed { exit_code: Some(3) };
        assert!(
            events.contains(&Event::Stopped { run_id: 1, reason }),
            "{}: {events:?}",
            runtime.id
        );
    }
}

#[test]
fn the_harness_refuses_to_run_without_jolt() {
    let dir = RunDir::create().unwrap();
    for runtime in runtimes_under_test() {
        let out = common::command(runtime, &dir).output().unwrap();
        assert_eq!(out.status.code(), Some(2), "{}", runtime.id);
        assert!(
            String::from_utf8_lossy(&out.stderr).contains("jolt run"),
            "{}",
            runtime.id
        );
    }
}

/// Console calls behave as the runtime's own would: an object with no prototype
/// logs fine, `console.toString()` is not mistaken for a console method, and a
/// method that does not exist throws instead of printing.
#[test]
fn console_calls_behave_like_the_runtimes_own() {
    let user = UserDir::new("console-edges");
    for runtime in runtimes_under_test() {
        let code = "__jolt.log(1, 1, 'log', Object.create(null));\n__jolt.log(2, 1, 'toString');\n__jolt.log(3, 1, 'nope', 'x');\n";
        let events = run_code(runtime, code, &user.0);
        let consoles: Vec<_> = events
            .iter()
            .filter_map(|e| match e {
                Event::Console { method, line, .. } => Some((method.as_str(), *line)),
                _ => None,
            })
            .collect();
        assert_eq!(consoles, [("log", Some(1))], "{}: {events:?}", runtime.id);
        let thrown = events.iter().find_map(|e| match e {
            Event::Error { error, .. } => Some(error.message.as_str()),
            _ => None,
        });
        assert_eq!(
            thrown,
            Some("console.nope is not a function"),
            "{}: {events:?}",
            runtime.id
        );
    }
}

#[test]
fn benchmarks_measure_each_case_without_instrumentation() {
    let user = UserDir::new("bench");
    for runtime in runtimes_under_test() {
        // As the app sends it (ADR 0025): the tab's code, then one reported call.
        let code = "const xs = Array.from({ length: 1000 }, (_, i) => i);\n\
                    ;__jolt.v(2, 1, __jolt.bench([() => {\nxs.map((x) => x * 2);\n}, () => {\nxs.slice(0, 10);\n}, () => {\nxs.nope();\n}, async () => 1]), true);\n";
        let events = run_code(runtime, code, &user.0);
        let id = runtime.id;
        let text = values(&events)
            .into_iter()
            .find_map(|(line, _, preview)| match preview {
                Preview::String { value, .. } if line == 2 => Some(value),
                _ => None,
            })
            .unwrap_or_else(|| panic!("{id}: no benchmark results: {events:?}"));
        let results: serde_json::Value = serde_json::from_str(&text).unwrap();
        let rate = |i: usize| results[i]["hz"].as_f64().unwrap_or(0.0);
        assert!(rate(0) > 0.0 && rate(1) > rate(0), "{id}: {text}");
        assert!(results[0]["samples"].as_u64().unwrap() >= 5, "{id}: {text}");
        assert!(
            results[0]["rme"].as_f64().unwrap().is_finite(),
            "{id}: {text}"
        );
        assert!(
            results[2]["error"]
                .as_str()
                .unwrap()
                .starts_with("TypeError"),
            "{id}: {text}"
        );
        assert_eq!(results[3]["error"], "async", "{id}: {text}");
    }
}
