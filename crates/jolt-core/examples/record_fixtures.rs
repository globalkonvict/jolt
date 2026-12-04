//! Records real runs for the desktop app's browser-preview mode.
//!
//! Why it exists: `pnpm dev:web` runs the UI in a browser, which cannot start a
//! runtime, so it replays runs recorded here from the real engine (BUILD_BRIEF
//! section 4.3). Each snippet in `apps/desktop/fixtures/snippets` runs through
//! the same `Session` the app uses, on every installed runtime, and every
//! truncated value it reports is expanded, so the inspector can open it too.
//! Each program in `apps/desktop/fixtures/benchmarks` is run without
//! instrumentation, as benchmark mode sends it (ADR 0025).
//! Talks to: `jolt_core::session` and the installed runtimes. Writes
//! `apps/desktop/src/ipc/fixtures/recordings.json`, with the home and temporary
//! folders replaced so no personal path is committed.
//! Run: `cargo run -p jolt-core --example record_fixtures`.

use jolt_core::packages::PackageFolder;
use jolt_core::protocol::{Event, Preview};
use jolt_core::runtimes::{DetectOptions, Permissions, Support, detect};
use jolt_core::session::{RunSpec, RunStart, Session, Sink};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Long enough for every snippet but the runaway one, which shows the timeout.
const TIMEOUT_MS: u32 = 1_500;
/// A benchmark times each case for about 0.7 s.
const BENCH_TIMEOUT_MS: u32 = 15_000;
/// Timers and promises that settle shortly after `finished` are recorded too.
const LATE_EVENTS: Duration = Duration::from_millis(300);
/// Most `expand` replies recorded per run.
const MAX_EXPANSIONS: usize = 40;

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let snippets = root.join("apps/desktop/fixtures/snippets");
    let found: Vec<_> = detect(&DetectOptions::default())
        .into_iter()
        .filter(|r| r.support == Support::Supported)
        .collect();
    let mut session = Session::new(
        found.clone(),
        PackageFolder::open(&std::env::temp_dir().join("jolt-record-fixtures"))
            .expect("a package folder"),
    )
    .expect("a run folder");
    // Snippets run as typed code; benchmarks as benchmark mode sends them, under
    // a name of their own so `?snippet=` still finds the snippet.
    let mut files: Vec<(PathBuf, bool)> = listed(&snippets)
        .into_iter()
        .map(|file| (file, true))
        .chain(
            listed(&root.join("apps/desktop/fixtures/benchmarks"))
                .into_iter()
                .map(|file| (file, false)),
        )
        .collect();
    files.sort();
    let mut runs = Vec::new();
    for runtime in &found {
        for (file, instrument) in &files {
            let code = std::fs::read_to_string(file).expect("a readable snippet");
            let stem = file.file_stem().unwrap().to_string_lossy().into_owned();
            let name = if *instrument {
                stem
            } else {
                format!("{stem}.benchmark")
            };
            let timeout_ms = if *instrument {
                TIMEOUT_MS
            } else {
                BENCH_TIMEOUT_MS
            };
            let extension = file
                .extension()
                .map_or("ts".into(), |e| e.to_string_lossy());
            let spec = RunSpec {
                tab: name.clone(),
                code: code.clone(),
                filename: format!("scratch.{extension}"),
                folder: Some(std::env::temp_dir().to_string_lossy().into_owned()),
                runtime: runtime.id.into(),
                runtime_path: runtime.path.to_string_lossy().into_owned(),
                logpoints: vec![],
                timeout_ms,
                loop_cap: 100,
                env: Default::default(),
                permissions: Permissions::ALL,
                instrument: *instrument,
            };
            let (sink, events) = collector();
            let start = session.run(&spec, sink).expect("the run starts");
            let (recorded, expanded) = match &start {
                RunStart::Started { run_id, .. } => {
                    record(&mut session, &name, *run_id, timeout_ms, &events)
                }
                RunStart::SyntaxError { .. } => (vec![], vec![]),
            };
            session.close_tab(&name);
            println!("{name} on {}: {} events", runtime.id, recorded.len());
            runs.push(json!({
                "name": name,
                "filename": spec.filename,
                "code": code,
                "runtime": runtime.id,
                "start": start,
                "events": recorded,
                "expanded": expanded,
            }));
        }
    }
    let text = serde_json::to_string(&json!({ "runtimes": found, "runs": runs }))
        .expect("recordings serialize");
    let out = root.join("apps/desktop/src/ipc/fixtures/recordings.json");
    std::fs::create_dir_all(out.parent().unwrap()).expect("the fixtures folder");
    std::fs::write(&out, format!("{}\n", private(&text))).expect("recordings written");
    println!("wrote {}", out.display());
}

/// The files in a fixtures folder.
fn listed(folder: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(folder)
        .unwrap_or_else(|_| panic!("{} exists", folder.display()))
        .map(|entry| entry.expect("a fixture").path())
        .collect()
}

fn collector() -> (Sink, Receiver<Event>) {
    let (sender, receiver) = channel();
    let sender = Mutex::new(sender);
    let sink: Sink = Arc::new(move |event| {
        let _ = sender.lock().unwrap().send(event);
    });
    (sink, receiver)
}

/// Collects a run's events, then expands every truncated value it reported (and those in the replies).
fn record(
    session: &mut Session,
    tab: &str,
    run_id: u32,
    timeout_ms: u32,
    events: &Receiver<Event>,
) -> (Vec<Event>, Vec<Event>) {
    let mut recorded = Vec::new();
    let mut settled_at: Option<Instant> = None;
    let give_up = Instant::now() + Duration::from_millis(u64::from(timeout_ms) + 3_000);
    while settled_at.is_none_or(|at| at.elapsed() < LATE_EVENTS) && Instant::now() < give_up {
        if let Ok(event) = events.recv_timeout(Duration::from_millis(20)) {
            if matches!(event, Event::Finished { .. } | Event::Stopped { .. }) {
                settled_at.get_or_insert_with(Instant::now);
            }
            recorded.push(event);
        }
    }
    let mut handles: Vec<u32> = recorded.iter().flat_map(event_handles).collect();
    let mut expanded = Vec::new();
    let mut seen = std::collections::HashSet::new();
    while let Some(handle) = handles.pop() {
        if !seen.insert(handle) {
            continue;
        }
        if expanded.len() >= MAX_EXPANSIONS || session.expand(tab, run_id, handle).is_err() {
            break;
        }
        let deadline = Instant::now() + Duration::from_secs(2);
        while let Ok(event) =
            events.recv_timeout(deadline.saturating_duration_since(Instant::now()))
        {
            if let Event::Expanded {
                handle: h, value, ..
            } = &event
                && *h == handle
            {
                collect_handles(value, &mut handles);
                expanded.push(event);
                break;
            }
        }
    }
    (recorded, expanded)
}

fn event_handles(event: &Event) -> Vec<u32> {
    let mut found = Vec::new();
    match event {
        Event::Value { value, .. } => collect_handles(value, &mut found),
        Event::Console { args, .. } => args.iter().for_each(|a| collect_handles(a, &mut found)),
        _ => {}
    }
    found
}

/// The handle of every truncated value inside a preview: the ones the inspector fetches.
fn collect_handles(preview: &Preview, found: &mut Vec<u32>) {
    let value = serde_json::to_value(preview).expect("previews serialize");
    walk(&value, found);
}

fn walk(value: &Value, found: &mut Vec<u32>) {
    match value {
        Value::Object(map) => {
            let truncated = map.get("kind").and_then(Value::as_str) == Some("truncated");
            if let Some(handle) = map
                .get("handle")
                .and_then(Value::as_u64)
                .filter(|_| truncated)
            {
                found.push(handle as u32);
            }
            map.values().for_each(|v| walk(v, found));
        }
        Value::Array(items) => items.iter().for_each(|v| walk(v, found)),
        _ => {}
    }
}

/// Replaces the home and temporary folders, which name the person who recorded.
fn private(text: &str) -> String {
    let mut text = text.to_string();
    let temp = std::env::temp_dir();
    let mut folders: Vec<(String, &str)> = vec![(temp.to_string_lossy().into_owned(), "/tmp/")];
    if let Ok(real) = temp.canonicalize() {
        folders.push((real.to_string_lossy().into_owned(), "/tmp/"));
    }
    if let Some(home) = std::env::home_dir() {
        folders.push((home.to_string_lossy().into_owned(), "~"));
    }
    // Longest first, so `/private/var/…` is replaced before `/var/…` inside it.
    folders.sort_by_key(|(folder, _)| std::cmp::Reverse(folder.len()));
    for (folder, replacement) in folders {
        let folder = folder.trim_end_matches('/');
        let replacement = replacement.trim_end_matches('/');
        text = text.replace(folder, replacement);
    }
    text
}
