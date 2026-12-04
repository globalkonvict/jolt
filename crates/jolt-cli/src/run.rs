//! `jolt run <file>`: transform, run on a runtime, print each line's result.
//!
//! Why it exists: the same engine the desktop app uses, in a terminal
//! (BUILD_BRIEF section 3.3), which also makes it the end-to-end test surface.
//! Talks to: `jolt-transform` (instrumented code and source map), `jolt-core`
//! (runtime detection, run folder, supervisor, stack mapping) and `format`.

use crate::{format, text};
use jolt_core::harness::RunDir;
use jolt_core::protocol::{Event, StopReason};
use jolt_core::runtimes::{self, DetectOptions, Installed, detect, preferred};
use jolt_core::stacks::{map_error, map_preview};
use jolt_core::supervisor::{DEFAULT_LOOP_CAP, Next, RunRequest, Runner, RunnerOptions};
use jolt_transform::{TransformError, TransformOptions, TransformOutput, transform};
use std::collections::BTreeMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

/// Set by the Ctrl+C handler; the event loop checks it between events (ADR 0016, rule 7).
static INTERRUPTED: AtomicBool = AtomicBool::new(false);
/// Exit code after Ctrl+C, as shells expect (128 + SIGINT).
const INTERRUPTED_EXIT: u8 = 130;

/// Runs `file` and prints the results. Exit code 0 when the run finished without errors.
pub fn run(file: &Path, runtime: Option<&str>, timeout_ms: u32, json: bool) -> ExitCode {
    match try_run(file, runtime, timeout_ms, json) {
        Ok(code) => code,
        Err(message) => {
            eprintln!("error: {message}");
            ExitCode::FAILURE
        }
    }
}

fn try_run(
    file: &Path,
    runtime: Option<&str>,
    timeout_ms: u32,
    json: bool,
) -> Result<ExitCode, String> {
    let source = std::fs::read_to_string(file)
        .map_err(|e| format!("could not read {}: {e}", file.display()))?;
    let absolute =
        std::path::absolute(file).map_err(|e| format!("could not find {}: {e}", file.display()))?;
    let base_dir = absolute
        .parent()
        .map_or_else(|| PathBuf::from("."), Path::to_path_buf);
    let filename = absolute
        .file_name()
        .map_or_else(|| "scratch.js".into(), |n| n.to_string_lossy().into_owned());
    let installed = pick_runtime(runtime)?;
    let options = TransformOptions {
        filename: filename.clone(),
        base_dir: Some(base_dir.clone()),
        logpoints: Vec::new(),
    };
    let output = match transform(&source, &options) {
        Ok(output) => output,
        Err(TransformError::Syntax(diagnostics)) => {
            for d in diagnostics {
                eprintln!("{}:{}:{}: {}", file.display(), d.line, d.column, d.message);
            }
            return Ok(ExitCode::FAILURE);
        }
    };
    for w in &output.warnings {
        eprintln!(
            "{}:{}:{}: warning: {}",
            file.display(),
            w.line,
            w.column,
            w.message
        );
    }
    let dir = RunDir::create().map_err(|e| format!("could not create a temporary folder: {e}"))?;
    let module = dir
        .write_module(1, &output.code)
        .map_err(|e| format!("could not write the run file: {e}"))?;
    let adapter = runtimes::adapter(installed.id).expect("detected runtimes have adapters");
    let command = adapter.run_command(&installed.path, &dir.harness());
    let mut runner =
        Runner::start(command, &RunnerOptions::new(&base_dir)).map_err(|e| e.to_string())?;
    let request = RunRequest {
        run_id: 1,
        module_path: module.clone(),
        base_dir,
        filename: filename.clone(),
        loop_cap: DEFAULT_LOOP_CAP,
    };
    runner.run(&request).map_err(|e| e.to_string())?;
    // A second handler cannot be set; the first one already does the job.
    let _ = ctrlc::set_handler(|| INTERRUPTED.store(true, Ordering::SeqCst));
    let mapper = Mapper {
        output: &output,
        module,
        filename,
    };
    let mut report = Report::default();
    let started = Instant::now();
    drive(
        &mut runner,
        Duration::from_millis(u64::from(timeout_ms)),
        |mut event| {
            mapper.apply(&mut event);
            let line = serde_json::to_string(&event).expect("events always serialize");
            // Nobody reads any more (`jolt run --json | head`): stop like Ctrl+C, never panic.
            if json && writeln!(std::io::stdout(), "{line}").is_err() {
                INTERRUPTED.store(true, Ordering::SeqCst);
            }
            report.add(event);
        },
    )
    .map_err(|e| e.to_string())?;
    if !json {
        let (runtime_id, version) = runner.runtime();
        let name = adapter.display_name();
        // The run is over, so a closed pipe (`| head`) only loses text nobody wanted.
        let _ = write!(
            std::io::stdout(),
            "{} · {name} {version} ({runtime_id}) · {} ms\n{}",
            file.display(),
            started.elapsed().as_millis(),
            report.listing(&source)
        );
    }
    Ok(match (INTERRUPTED.load(Ordering::SeqCst), report.failed) {
        (true, _) => ExitCode::from(INTERRUPTED_EXIT),
        (false, true) => ExitCode::FAILURE,
        (false, false) => ExitCode::SUCCESS,
    })
}

/// The runtime to use: the named one, or the first supported one in registry order.
fn pick_runtime(id: Option<&str>) -> Result<Installed, String> {
    let found = detect(&DetectOptions::default());
    match id {
        Some(id) => preferred(&found, id)
            .cloned()
            .ok_or_else(|| text::runtime_missing(id)),
        None => runtimes::registry()
            .iter()
            .find_map(|a| preferred(&found, a.id()).cloned())
            .ok_or_else(|| text::NO_RUNTIME.to_string()),
    }
}

/// Feeds events to `emit` until the runner exits, closing its input after
/// `finished` and stopping it on timeout or Ctrl+C.
fn drive(
    runner: &mut Runner,
    timeout: Duration,
    mut emit: impl FnMut(Event),
) -> Result<(), jolt_core::supervisor::SuperviseError> {
    let deadline = Instant::now() + timeout;
    let mut stopped = false;
    loop {
        if !stopped && INTERRUPTED.load(Ordering::SeqCst) {
            emit(runner.stop(StopReason::User));
            stopped = true;
        }
        // Short steps keep Ctrl+C responsive; after a stop only the exit is awaited.
        let soon = Instant::now() + Duration::from_millis(50);
        let step = if stopped { soon } else { soon.min(deadline) };
        match runner.next(step)? {
            Next::Event(event) => {
                if matches!(event, Event::Finished { .. }) {
                    runner.close_input();
                }
                emit(event);
            }
            Next::Exited { .. } => return Ok(()),
            Next::Deadline if !stopped && Instant::now() >= deadline => {
                emit(runner.stop(StopReason::Timeout {
                    limit_ms: timeout.as_millis() as u32,
                }));
                stopped = true;
            }
            Next::Deadline => {}
        }
    }
}

/// Points positions in events at the user's file.
struct Mapper<'a> {
    output: &'a TransformOutput,
    module: PathBuf,
    filename: String,
}

impl Mapper<'_> {
    fn apply(&self, event: &mut Event) {
        let map = |line: u32, column: u32| {
            self.output
                .original_position(line, column)
                .map(|p| (p.line, p.column))
        };
        match event {
            Event::Error { error, .. } => map_error(error, &self.module, &self.filename, &map),
            Event::Value { value, .. } => map_preview(value, &self.module, &self.filename, &map),
            Event::Console { args, .. } => {
                args.iter_mut()
                    .for_each(|arg| map_preview(arg, &self.module, &self.filename, &map));
            }
            _ => {}
        }
    }
}

/// Everything a run reported, ready to print beside the source.
#[derive(Default)]
struct Report {
    /// Latest value per (line, column, iteration): a settled promise replaces its pending value.
    values: BTreeMap<(u32, u32, u32), String>,
    /// Console output and errors that belong to a line, in arrival order.
    notes: BTreeMap<u32, Vec<String>>,
    /// Output that belongs to no line.
    console: Vec<String>,
    /// Lines whose loop produced more values than were recorded.
    capped: BTreeMap<u32, u32>,
    /// The `stopped` line, if the run was stopped.
    stopped: Option<String>,
    /// Whether an error or a stop happened.
    failed: bool,
}

impl Report {
    fn add(&mut self, event: Event) {
        match event {
            Event::Value {
                line,
                column,
                iteration,
                value,
                ..
            } => {
                self.values.insert(
                    (line, column, iteration),
                    format::preview(&value, format::Strings::Quoted),
                );
            }
            Event::Console {
                method, line, args, ..
            } => {
                let note = format!("{method}: {}", format::console_args(&args));
                match line {
                    Some(line) => self.notes.entry(line).or_default().push(note),
                    None => self.console.push(note),
                }
            }
            Event::Error { error, .. } => {
                self.failed = true;
                let summary = format!("{}: {}", error.name, error.message);
                match error.line {
                    Some(line) => self
                        .notes
                        .entry(line)
                        .or_default()
                        .push(format!("error: {summary}")),
                    None => self
                        .console
                        .push(format!("error: {}", error.stack.unwrap_or(summary))),
                }
            }
            Event::Output { stream, text, .. } => self
                .console
                .push(format!("{}: {text}", stream_name(stream))),
            Event::Finished { capped, .. } => self
                .capped
                .extend(capped.into_iter().map(|c| (c.line, c.count))),
            Event::Stopped { reason, .. } => {
                self.failed = true;
                self.stopped = Some(text::stopped(&reason));
            }
            _ => {}
        }
    }

    /// The source with each line's results beside it, then unattributed output.
    fn listing(&self, source: &str) -> String {
        let lines: Vec<&str> = source.lines().collect();
        let number_width = lines.len().max(1).to_string().len();
        let code_width = lines
            .iter()
            .map(|l| l.chars().count())
            .max()
            .unwrap_or(0)
            .min(60);
        let mut out = String::new();
        for (index, code) in lines.iter().enumerate() {
            let line = index as u32 + 1;
            let results = self.results(line);
            if results.is_empty() {
                out.push_str(&format!("{line:>number_width$} │ {code}\n"));
            } else {
                out.push_str(&format!(
                    "{line:>number_width$} │ {code:<code_width$}  {}\n",
                    results.join(" | ")
                ));
            }
        }
        if !self.console.is_empty() {
            out.push_str(&format!("{}\n", text::CONSOLE_HEADING));
            for entry in &self.console {
                out.push_str(&format!("  {}\n", entry.replace('\n', "\n  ")));
            }
        }
        if let Some(stopped) = &self.stopped {
            out.push_str(&format!("{stopped}\n"));
        }
        out
    }

    fn results(&self, line: u32) -> Vec<String> {
        let mut results: Vec<String> = self
            .values
            .range((line, 0, 0)..=(line, u32::MAX, u32::MAX))
            .map(|(_, v)| v.clone())
            .collect();
        if let Some(count) = self.capped.get(&line) {
            results.push(format!("… {} more", count.saturating_sub(DEFAULT_LOOP_CAP)));
        }
        results.extend(self.notes.get(&line).into_iter().flatten().cloned());
        results
    }
}

fn stream_name(stream: jolt_core::protocol::Stream) -> &'static str {
    match stream {
        jolt_core::protocol::Stream::Stdout => "stdout",
        jolt_core::protocol::Stream::Stderr => "stderr",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use jolt_core::protocol::{ErrorInfo, Preview, PromiseState};

    #[test]
    fn the_listing_puts_results_beside_their_lines() {
        let mut report = Report::default();
        let number = |n: &str| Preview::Number { value: n.into() };
        let value = |line, iteration, value| Event::Value {
            run_id: 1,
            line,
            column: 1,
            iteration,
            explicit: false,
            value,
        };
        report.add(value(
            2,
            0,
            Preview::Promise {
                state: PromiseState::Pending,
                value: None,
            },
        ));
        report.add(value(
            2,
            0,
            Preview::Promise {
                state: PromiseState::Fulfilled,
                value: Some(Box::new(number("5"))),
            },
        ));
        report.add(value(3, 0, number("0")));
        report.add(value(3, 1, number("1")));
        report.add(Event::Console {
            run_id: 1,
            method: "log".into(),
            line: Some(1),
            args: vec![number("7")],
        });
        let error = ErrorInfo {
            name: "Error".into(),
            message: "x".into(),
            stack: Some("Error: x\n    at a".into()),
            line: None,
            column: None,
        };
        report.add(Event::Error { run_id: 1, error });
        report.add(Event::Stopped {
            run_id: 1,
            reason: StopReason::Timeout { limit_ms: 5 },
        });
        let listing = report.listing("a()\nb\nc\nd");
        assert_eq!(
            listing,
            "1 │ a()  log: 7\n2 │ b    Promise { 5 }\n3 │ c    0 | 1\n4 │ d\nconsole:\n  error: Error: x\n      at a\nstopped: still running after 5 ms (raise the limit with --timeout)\n"
        );
        assert!(report.failed);
    }
}
