//! End-to-end tests of the `jolt` binary on every installed runtime.
//!
//! Why it exists: `jolt run` is the main integration-test surface (BUILD_BRIEF
//! section 3.3): transform, harness, supervisor and printing together, on real
//! runtimes. `JOLT_TEST_RUNTIME=<id>` limits it to one runtime (the per-runtime
//! rows of `pnpm verify`); a missing runtime prints SKIPPED; Node.js is required.
//! Talks to: the built `jolt` binary.

use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::time::{Duration, Instant};

fn jolt() -> Command {
    Command::new(env!("CARGO_BIN_EXE_jolt"))
}

/// Supported runtime ids to test, from `jolt runtimes --json`.
fn runtimes_under_test() -> Vec<String> {
    let out = jolt().args(["runtimes", "--json"]).output().unwrap();
    let found: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap();
    let supported = |id: &str| {
        found
            .as_array()
            .unwrap()
            .iter()
            .any(|r| r["id"] == id && r["support"]["status"] == "supported")
    };
    let wanted = match std::env::var("JOLT_TEST_RUNTIME") {
        Ok(id) => vec![id],
        Err(_) => vec!["node".into(), "bun".into(), "deno".into()],
    };
    wanted
        .into_iter()
        .filter(|id| {
            let ok = supported(id);
            assert!(
                ok || id != "node",
                "Node.js 22.12 or newer is required for these tests"
            );
            if !ok {
                println!("SKIPPED {id}: not installed");
            }
            ok
        })
        .collect()
}

/// A temporary folder with the given files, removed when dropped.
struct Files(PathBuf);

impl Files {
    fn new(name: &str, files: &[(&str, &str)]) -> Files {
        let dir = std::env::temp_dir().join(format!("jolt-cli-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        for (file, text) in files {
            std::fs::write(dir.join(file), text).unwrap();
        }
        Files(dir)
    }

    fn path(&self, file: &str) -> PathBuf {
        self.0.join(file)
    }
}

impl Drop for Files {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn run(runtime: &str, file: &Path, extra: &[&str]) -> (Output, String) {
    let out = jolt()
        .arg("run")
        .arg(file)
        .args(["--runtime", runtime])
        .args(extra)
        .output()
        .unwrap();
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    (out, stdout)
}

/// The listing line for a source line number.
fn line(listing: &str, number: u32) -> String {
    listing
        .lines()
        .find(|l| l.trim_start().starts_with(&format!("{number} │")))
        .unwrap_or_else(|| panic!("no line {number} in:\n{listing}"))
        .to_string()
}

const SCRATCH: &str = r#"interface User { name: string; age?: number }
const n: number = 21;
n * 2;
console.log("n is", n);
const items = [1, 2, 3].map((x) => x * n); //?
for (let i = 0; i < 3; i++) {
  i * 10; //?
}
const user = { name: "Ada" } as User;
user;
await Promise.resolve("awaited");
const { twice } = require("./helper.cjs");
twice(4);
import { three } from "./helper.mjs";
three;
__filename.endsWith("scratch.ts");
"#;

#[test]
fn run_prints_each_lines_result() {
    let files = Files::new(
        "listing",
        &[
            ("scratch.ts", SCRATCH),
            ("helper.cjs", "module.exports = { twice: (x) => x * 2 };\n"),
            ("helper.mjs", "export const three = 3;\n"),
        ],
    );
    for runtime in runtimes_under_test() {
        let (out, listing) = run(&runtime, &files.path("scratch.ts"), &[]);
        let context = format!(
            "{runtime}:\n{listing}{}",
            String::from_utf8_lossy(&out.stderr)
        );
        assert!(out.status.success(), "{context}");
        assert!(line(&listing, 3).ends_with("42"), "{context}");
        assert!(line(&listing, 4).ends_with("log: n is 21"), "{context}");
        assert!(line(&listing, 5).ends_with("[ 21, 42, 63 ]"), "{context}");
        assert!(line(&listing, 7).ends_with("0 | 10 | 20"), "{context}");
        assert!(
            line(&listing, 10).ends_with("{ name: \"Ada\" }"),
            "{context}"
        );
        assert!(line(&listing, 11).ends_with("\"awaited\""), "{context}");
        assert!(line(&listing, 13).ends_with("8"), "{context}");
        assert!(line(&listing, 15).ends_with("3"), "{context}");
        assert!(line(&listing, 16).ends_with("true"), "{context}");
        assert!(
            line(&listing, 1).ends_with("interface User { name: string; age?: number }"),
            "{context}"
        );
    }
}

#[test]
fn errors_point_at_the_users_line() {
    let code = "type T = { a: number };\nconst t: T = { a: 1 };\nfunction fail(): never {\n  throw new TypeError(\"bad \" + t.a);\n}\nfail();\n";
    let files = Files::new("errors", &[("broken.ts", code)]);
    for runtime in runtimes_under_test() {
        let (out, listing) = run(&runtime, &files.path("broken.ts"), &[]);
        assert_eq!(out.status.code(), Some(1), "{runtime}:\n{listing}");
        assert!(
            line(&listing, 4).ends_with("error: TypeError: bad 1"),
            "{runtime}:\n{listing}"
        );
    }
}

#[test]
fn json_mode_streams_events() {
    let files = Files::new(
        "json",
        &[("a.js", "const a = 1;\na + 1;\nconsole.log(a);\n")],
    );
    for runtime in runtimes_under_test() {
        let (out, stdout) = run(&runtime, &files.path("a.js"), &["--json"]);
        assert!(out.status.success(), "{runtime}: {stdout}");
        let events: Vec<serde_json::Value> = stdout
            .lines()
            .map(|l| serde_json::from_str(l).unwrap())
            .collect();
        let value = events.iter().find(|e| e["type"] == "value").unwrap();
        assert_eq!(
            (value["line"].as_u64(), value["value"]["value"].as_str()),
            (Some(2), Some("2"))
        );
        assert!(
            events
                .iter()
                .any(|e| e["type"] == "console" && e["line"] == 3),
            "{runtime}: {stdout}"
        );
        assert!(
            events.iter().any(|e| e["type"] == "finished"),
            "{runtime}: {stdout}"
        );
    }
}

#[test]
fn syntax_errors_name_the_position() {
    let files = Files::new("syntax", &[("bad.ts", "const ok = 1;\nconst = 2;\n")]);
    let out = jolt()
        .arg("run")
        .arg(files.path("bad.ts"))
        .output()
        .unwrap();
    let stderr = String::from_utf8_lossy(&out.stderr);
    assert_eq!(out.status.code(), Some(1));
    assert!(stderr.contains("bad.ts:2:"), "{stderr}");
}

#[test]
fn a_runaway_loop_is_stopped_by_the_timeout() {
    let files = Files::new(
        "runaway",
        &[("loop.js", "let i = 0;\nwhile (true) { i++; }\n")],
    );
    for runtime in runtimes_under_test() {
        let started = Instant::now();
        let (out, listing) = run(&runtime, &files.path("loop.js"), &["--timeout", "300"]);
        assert_eq!(out.status.code(), Some(1), "{runtime}:\n{listing}");
        assert!(
            listing.contains("stopped: still running after 300 ms"),
            "{runtime}:\n{listing}"
        );
        assert!(
            started.elapsed() < Duration::from_secs(5),
            "{runtime}: took {:?}",
            started.elapsed()
        );
    }
}

#[test]
fn usage_errors_exit_with_2() {
    let out = jolt().args(["run"]).output().unwrap();
    assert_eq!(out.status.code(), Some(2));
    let out = jolt()
        .args(["run", "x.js", "--runtime", "rhino"])
        .output()
        .unwrap();
    assert!(String::from_utf8_lossy(&out.stderr).contains("not a runtime Jolt knows"));
}

/// Ctrl+C reaches only `jolt`, because the runner leads its own process group;
/// `jolt` must kill the runner and exit with 130 (ADR 0016, rule 7).
#[cfg(unix)]
#[test]
fn ctrl_c_kills_the_runner_and_exits_with_130() {
    let files = Files::new(
        "interrupt",
        &[("spin.js", "process.pid;\nwhile (true) {}\n")],
    );
    let mut child = jolt()
        .arg("run")
        .arg(files.path("spin.js"))
        .args(["--runtime", "node", "--json", "--timeout", "20000"])
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let runner_pid: u32 = loop {
        let event: serde_json::Value =
            serde_json::from_str(&lines.next().unwrap().unwrap()).unwrap();
        if event["type"] == "value" {
            break event["value"]["value"].as_str().unwrap().parse().unwrap();
        }
    };
    Command::new("kill")
        .args(["-INT", &child.id().to_string()])
        .status()
        .unwrap();
    let status = child.wait().unwrap();
    assert_eq!(status.code(), Some(130));
    let deadline = Instant::now() + Duration::from_secs(3);
    while Command::new("kill")
        .args(["-0", &runner_pid.to_string()])
        .stderr(Stdio::null())
        .status()
        .unwrap()
        .success()
    {
        assert!(
            Instant::now() < deadline,
            "runner {runner_pid} outlived Ctrl+C"
        );
        std::thread::sleep(Duration::from_millis(50));
    }
}

#[test]
fn runtimes_lists_node() {
    let out = jolt().arg("runtimes").output().unwrap();
    let stdout = String::from_utf8_lossy(&out.stdout);
    assert!(out.status.success());
    assert!(
        stdout
            .lines()
            .any(|l| l.starts_with("node") && l.contains("supported")),
        "{stdout}"
    );
}

/// `jolt run --json | head` closes the pipe while the run goes on; `jolt` must
/// stop the runner and exit like an interruption instead of panicking.
#[test]
fn a_closed_output_pipe_stops_the_run_without_a_panic() {
    let files = Files::new(
        "pipe",
        &[("tick.js", "setInterval(() => console.log(\"tick\"), 10);\n")],
    );
    let started = Instant::now();
    let mut child = jolt()
        .arg("run")
        .arg(files.path("tick.js"))
        .args(["--runtime", "node", "--json", "--timeout", "20000"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    assert!(lines.next().unwrap().unwrap().contains("runStarted"));
    drop(lines);
    let out = child.wait_with_output().unwrap();
    let stderr = String::from_utf8_lossy(&out.stderr);
    assert_eq!(out.status.code(), Some(130), "{stderr}");
    assert!(!stderr.contains("panicked"), "{stderr}");
    assert!(started.elapsed() < Duration::from_secs(5));
}
