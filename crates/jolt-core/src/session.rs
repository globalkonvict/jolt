//! Runs the desktop app's tabs: one warm runner per tab, numbered runs, stop and expand.
//!
//! Why it exists: the app runs code on every pause in typing (BUILD_BRIEF
//! section 6.1). Each run needs a fresh process (ADR 0013), a number the UI can
//! use to drop late events, a timeout, and a way to stop it, and all of it must
//! be testable without a window. The Tauri shell is a thin layer over this.
//! Talks to: `jolt-transform` (instrumented code and positions), `harness` (the
//! private run folder), `spare` and `supervisor` (processes), `stacks` (mapping
//! error positions back to the user's lines). Events go to the caller's [`Sink`].
//!
//! Each started run gets a pump thread that owns its runner and moves events
//! to the sink until the runner exits. Stop and Expand reach the pump as
//! messages on a channel, which it reads between short polls, so neither ever
//! waits on a runner that is busy.

use crate::harness::RunDir;
use crate::packages::{PackageFolder, link_project};
use crate::protocol::{ErrorInfo, Event, Preview, StopReason};
use crate::runtimes::{self, Grant, Installed, Permissions};
use crate::spare::Spare;
use crate::stacks::map_event;
use crate::supervisor::{Next, RunRequest, Runner, RunnerOptions, SuperviseError};
use jolt_transform::{ImportKind, TransformError, TransformOptions, TransformOutput, transform};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fmt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::mpsc::{Receiver, Sender, TryRecvError, channel};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use ts_rs::TS;

/// Where a run's events go. Called from a background thread, in event order.
pub type Sink = Arc<dyn Fn(Event) + Send + Sync>;

/// How long the pump waits for output before it checks for Stop and Expand.
const POLL: Duration = Duration::from_millis(20);

/// What the app asks to run.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct RunSpec {
    /// The tab's id. Each tab has its own runner.
    pub tab: String,
    /// The code exactly as typed.
    pub code: String,
    /// File name shown in stacks, such as `scratch.ts`. Its extension picks TypeScript or JavaScript.
    pub filename: String,
    /// The folder the code runs in (project mode). `None` means the home folder.
    pub folder: Option<String>,
    /// Runtime id: `node`, `bun` or `deno`.
    pub runtime: String,
    /// The runtime executable, as listed by detection.
    pub runtime_path: String,
    /// Extra 1-based lines to report (logpoints).
    pub logpoints: Vec<u32>,
    /// Wall-clock limit for the run, in milliseconds.
    pub timeout_ms: u32,
    /// Values one line may report per run before the rest are only counted.
    pub loop_cap: u32,
    /// Environment variables for the run, on top of Jolt's own environment:
    /// the global ones, then the tab's `.env` file, then the tab's own, later ones
    /// winning (ADR 0021). The window merges them; this is the result.
    pub env: EnvVars,
    /// What the code may do, for runtimes with permission flags (Deno, ADR 0024).
    pub permissions: Permissions,
    /// Whether lines report their values. False only for a benchmark, whose
    /// timings must not include Jolt's reporting (ADR 0025).
    pub instrument: bool,
}

/// Environment variables as `(name, value)` pairs. Debug output lists the
/// names only, so a value can never reach a log or an error message (ADR 0021).
#[derive(Clone, Default, PartialEq, Eq, Deserialize, TS)]
#[ts(export, export_to = "ipc.ts", type = "Array<[string, string]>")]
pub struct EnvVars(pub Vec<(String, String)>);

impl fmt::Debug for EnvVars {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_map()
            .entries(self.0.iter().map(|(name, _)| (name, "<hidden>")))
            .finish()
    }
}

/// What happened when a run was asked for.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "status", rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub enum RunStart {
    /// The run started; its events arrive on the sink.
    #[serde(rename_all = "camelCase")]
    Started {
        /// The run's id; every event of this run carries it.
        run_id: u32,
        /// Problems that do not stop the code, such as a `//?` line with nothing to report.
        warnings: Vec<Problem>,
        /// Packages the code imports that are not installed, so the app can
        /// offer to install them (ADR 0020). The run still starts.
        missing_packages: Vec<String>,
    },
    /// The code does not parse, so nothing ran.
    SyntaxError {
        /// What is wrong, and where.
        problems: Vec<Problem>,
    },
}

/// A message about a place in the user's code.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[ts(export, export_to = "ipc.ts")]
pub struct Problem {
    /// What is wrong.
    pub message: String,
    /// 1-based line.
    pub line: u32,
    /// 1-based column, in UTF-16 code units.
    pub column: u32,
}

/// Why a session request failed.
#[derive(Debug)]
pub enum SessionError {
    /// The private run folder could not be created or written.
    Files(std::io::Error),
    /// The runtime is not one detection found.
    UnknownRuntime {
        /// The id that was asked for.
        id: String,
    },
    /// The runtime could not be started.
    Start(SuperviseError),
    /// The tab has no run with that id any more.
    RunOver,
}

impl fmt::Display for SessionError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SessionError::Files(error) => write!(
                f,
                "could not write to the temporary folder ({error}). Check free disk space and try again."
            ),
            SessionError::UnknownRuntime { id } => write!(
                f,
                "the runtime `{id}` is not installed where Jolt found it before. Scan for runtimes again."
            ),
            SessionError::Start(error) => error.fmt(f),
            SessionError::RunOver => write!(
                f,
                "that run is over, so its values can no longer be expanded. Run the code again."
            ),
        }
    }
}

impl std::error::Error for SessionError {}

/// How a tab's runners are started. A change replaces the warm runner.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Launch {
    runtime: Installed,
    cwd: PathBuf,
    env: EnvVars,
    grant: Grant,
}

/// What the session can ask of a run's pump.
enum Control {
    Stop,
    Expand(u32),
}

/// A started run: how to reach its pump, and the pump itself.
struct Active {
    run_id: u32,
    control: Sender<Control>,
    pump: JoinHandle<()>,
}

struct Tab {
    launch: Launch,
    spare: Spare,
    active: Option<Active>,
}

/// All tabs' runners. Dropping it kills every runner it started.
pub struct Session {
    dir: RunDir,
    packages: PackageFolder,
    runtimes: Vec<Installed>,
    tabs: HashMap<String, Tab>,
    next_run: u32,
}

impl Session {
    /// Creates the private run folder inside `packages` (ADR 0020). `runtimes` is what detection found.
    pub fn new(runtimes: Vec<Installed>, packages: PackageFolder) -> Result<Session, SessionError> {
        Ok(Session {
            dir: RunDir::create_in(&packages.path().join(".runs")).map_err(SessionError::Files)?,
            packages,
            runtimes,
            tabs: HashMap::new(),
            next_run: 1,
        })
    }

    /// The runtimes `run` accepts: what detection found.
    pub fn runtimes(&self) -> &[Installed] {
        &self.runtimes
    }

    /// The app-managed package folder runs import from.
    pub fn packages(&self) -> &PackageFolder {
        &self.packages
    }

    /// Replaces the detected runtimes, after a rescan.
    pub fn set_runtimes(&mut self, runtimes: Vec<Installed>) {
        self.runtimes = runtimes;
    }

    /// Starts a run, stopping the tab's previous one. Events go to `sink`.
    pub fn run(&mut self, spec: &RunSpec, sink: Sink) -> Result<RunStart, SessionError> {
        let launch = self.launch(spec)?;
        // Not waited for: the old run's process dies in the background while this one starts.
        self.stop(&spec.tab);
        let options = TransformOptions {
            filename: spec.filename.clone(),
            base_dir: Some(launch.cwd.clone()),
            logpoints: spec.logpoints.clone(),
            instrument: spec.instrument,
        };
        let output = match transform(&spec.code, &options) {
            Ok(output) => output,
            Err(TransformError::Syntax(diagnostics)) => {
                let problems = diagnostics.into_iter().map(problem).collect();
                return Ok(RunStart::SyntaxError { problems });
            }
        };
        let run_id = self.next_run;
        self.next_run += 1;
        let project = spec
            .folder
            .as_ref()
            .map(PathBuf::from)
            .filter(|folder| folder.join("node_modules").is_dir());
        let module = match &project {
            Some(project) => link_project(self.dir.path(), project)
                .and_then(|folder| self.dir.write_module_in(&folder, run_id, &output.code)),
            None => self.dir.write_module(run_id, &output.code),
        }
        .map_err(SessionError::Files)?;
        let names: Vec<String> = output
            .imports
            .iter()
            .filter_map(|import| match &import.kind {
                ImportKind::Package { name } => Some(name.clone()),
                _ => None,
            })
            .collect();
        let mut missing_packages = self.packages.missing(&names, project.as_deref());
        missing_packages.sort();
        missing_packages.dedup();
        let tab = self.tab(&spec.tab, launch);
        let mut runner = tab.spare.take().map_err(SessionError::Start)?;
        let request = RunRequest {
            run_id,
            module_path: module.clone(),
            base_dir: tab.launch.cwd.clone(),
            filename: spec.filename.clone(),
            loop_cap: spec.loop_cap,
        };
        runner.run(&request).map_err(SessionError::Start)?;
        let warnings = output.warnings.iter().map(|w| problem(w.clone())).collect();
        let (control, inbox) = channel();
        let pump = Pump {
            run_id,
            runner,
            inbox,
            sink,
            output,
            module,
            filename: spec.filename.clone(),
            timeout: Duration::from_millis(u64::from(spec.timeout_ms)),
        };
        let pump = thread::spawn(move || pump.run());
        tab.active = Some(Active {
            run_id,
            control,
            pump,
        });
        Ok(RunStart::Started {
            run_id,
            warnings,
            missing_packages,
        })
    }

    /// Stops the tab's run, if any, and everything it started. The run's sink
    /// gets `stopped`. Returns the pump, which ends once the runner has exited.
    pub fn stop(&mut self, tab: &str) -> Option<JoinHandle<()>> {
        let active = self.tabs.get_mut(tab)?.active.take()?;
        // A pump that already ended has nothing left to stop.
        let _ = active.control.send(Control::Stop);
        Some(active.pump)
    }

    /// Asks the tab's runner for one more level of a truncated value. The reply
    /// arrives on the run's sink as an `expanded` event.
    pub fn expand(&mut self, tab: &str, run_id: u32, handle: u32) -> Result<(), SessionError> {
        let active = self
            .tabs
            .get(tab)
            .and_then(|t| t.active.as_ref())
            .filter(|active| active.run_id == run_id)
            .ok_or(SessionError::RunOver)?;
        active
            .control
            .send(Control::Expand(handle))
            .map_err(|_| SessionError::RunOver)
    }

    /// Stops the tab's run and its warm runner, and waits until the run's process is gone.
    pub fn close_tab(&mut self, tab: &str) {
        let pump = self.stop(tab);
        self.tabs.remove(tab);
        if let Some(pump) = pump {
            // A pump that panicked has dropped, and so killed, its runner already.
            let _ = pump.join();
        }
    }

    /// Stops every tab and deletes the run folder. Call on app exit only.
    pub fn shutdown(&mut self) {
        self.stop_runners();
        // Tauri exits without running destructors, so `RunDir`'s own clean-up never runs.
        let _ = std::fs::remove_dir_all(self.dir.path());
    }

    /// Ends every tab's runner; the next run of a tab starts a new one.
    pub fn stop_runners(&mut self) {
        let tabs: Vec<String> = self.tabs.keys().cloned().collect();
        tabs.iter().for_each(|tab| self.close_tab(tab));
    }

    /// The runtime and folder for a spec, checked against what detection found.
    fn launch(&self, spec: &RunSpec) -> Result<Launch, SessionError> {
        let runtime = self
            .runtimes
            .iter()
            .find(|r| r.id == spec.runtime && r.path == Path::new(&spec.runtime_path))
            .cloned()
            .ok_or_else(|| SessionError::UnknownRuntime {
                id: spec.runtime.clone(),
            })?;
        let cwd = match &spec.folder {
            Some(folder) => PathBuf::from(folder),
            None => std::env::home_dir().unwrap_or_else(std::env::temp_dir),
        };
        // The packages folder holds the run folder too. A project's own files are
        // what its code is built from, so they stay readable (ADR 0024).
        let mut jolt_folders = vec![self.packages.path().to_path_buf()];
        jolt_folders.extend(spec.folder.as_ref().map(PathBuf::from));
        Ok(Launch {
            runtime,
            cwd,
            env: spec.env.clone(),
            grant: Grant {
                permissions: spec.permissions,
                jolt_folders,
            },
        })
    }

    /// The tab, with a warm runner for `launch`; a new launch replaces the old runner.
    fn tab(&mut self, id: &str, launch: Launch) -> &mut Tab {
        let stale = self.tabs.get(id).is_some_and(|t| t.launch != launch);
        if stale {
            self.tabs.remove(id);
        }
        let dir = &self.dir;
        self.tabs.entry(id.to_string()).or_insert_with(|| {
            let adapter =
                runtimes::adapter(launch.runtime.id).expect("detected runtimes have adapters");
            let mut command =
                adapter.run_command(&launch.runtime.path, &dir.harness(), &launch.grant);
            command.envs(launch.env.0.iter().map(|(name, value)| (name, value)));
            let spare = Spare::new(command, RunnerOptions::new(&launch.cwd));
            Tab {
                launch,
                spare,
                active: None,
            }
        })
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        self.shutdown();
    }
}

/// One run's pump: everything it needs to move events from the runner to the sink.
struct Pump {
    run_id: u32,
    runner: Runner,
    inbox: Receiver<Control>,
    sink: Sink,
    output: TransformOutput,
    module: PathBuf,
    filename: String,
    timeout: Duration,
}

impl Pump {
    /// Moves events to the sink until the runner exits, mapping positions to
    /// the user's code, obeying Stop and Expand, and stopping the run when it
    /// outlives its timeout. Dropping the session's end of the channel stops it too.
    fn run(mut self) {
        let deadline = Instant::now() + self.timeout;
        let mut finished = false;
        let mut stopped = false;
        loop {
            match self.inbox.try_recv() {
                Ok(Control::Expand(handle)) => self.expand(handle),
                Ok(Control::Stop) | Err(TryRecvError::Disconnected) if !stopped => {
                    stopped = true;
                    let event = self.runner.stop(StopReason::User);
                    (self.sink)(event);
                }
                _ => {}
            }
            // Checked on every turn, not only when the runner is quiet, so a steady
            // stream of events can never outrun the limit.
            // shortcut: the timeout ends at `finished` (ADR 0016), so a timer that spins
            // after it runs until the next run, a live edit or closing the tab; upgrade
            // with a harness heartbeat after `finished` (docs/ROADMAP.md).
            if !finished && !stopped && Instant::now() >= deadline {
                stopped = true;
                let limit_ms = u32::try_from(self.timeout.as_millis()).unwrap_or(u32::MAX);
                let event = self.runner.stop(StopReason::Timeout { limit_ms });
                self.send(event);
                continue;
            }
            let event = match self.runner.next(Instant::now() + POLL) {
                Ok(Next::Event(event)) => event,
                Ok(Next::Exited { .. }) => break,
                Ok(Next::Deadline) => continue,
                Err(error) => {
                    stopped = true;
                    (self.sink)(self.failure(error.to_string()));
                    self.runner.stop(StopReason::Crashed { exit_code: None })
                }
            };
            finished |= matches!(event, Event::Finished { .. });
            self.send(event);
        }
        // The runtime loaded the module long ago; the file is no longer needed.
        let _ = std::fs::remove_file(&self.module);
    }

    fn expand(&mut self, handle: u32) {
        if self.runner.expand(handle).is_err() {
            let value = Preview::Other {
                description: "value no longer available".into(),
            };
            let run_id = self.run_id;
            self.send(Event::Expanded {
                run_id,
                handle,
                value,
            });
        }
    }

    fn send(&self, mut event: Event) {
        let map = |line: u32, column: u32| {
            self.output
                .original_position(line, column)
                .map(|p| (p.line, p.column))
        };
        map_event(&mut event, &self.module, &self.filename, &map);
        (self.sink)(event);
    }

    fn failure(&self, message: String) -> Event {
        Event::Error {
            run_id: self.run_id,
            error: ErrorInfo {
                name: "Error".into(),
                message,
                stack: None,
                line: None,
                column: None,
            },
        }
    }
}

fn problem(diagnostic: jolt_transform::Diagnostic) -> Problem {
    Problem {
        message: diagnostic.message,
        line: diagnostic.line,
        column: diagnostic.column,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::runtimes::{Support, Version};

    fn spec(runtime: &str, path: &str) -> RunSpec {
        RunSpec {
            tab: "t".into(),
            code: "1".into(),
            filename: "scratch.ts".into(),
            folder: Some("/x".into()),
            runtime: runtime.into(),
            runtime_path: path.into(),
            logpoints: vec![],
            timeout_ms: 1000,
            loop_cap: 10,
            env: EnvVars::default(),
            permissions: Permissions::ALL,
            instrument: true,
        }
    }

    fn test_packages() -> PackageFolder {
        PackageFolder::open(&std::env::temp_dir().join("jolt-session-unit")).unwrap()
    }

    fn fake_node() -> Installed {
        Installed {
            id: "node",
            name: "Node.js",
            version: Version::new(22, 12, 0),
            path: "/bin/node".into(),
            found_by: "PATH".into(),
            support: Support::Supported,
        }
    }

    #[test]
    fn only_detected_runtimes_may_run() {
        let session = Session::new(vec![fake_node()], test_packages()).unwrap();
        let launch = session.launch(&spec("node", "/bin/node")).unwrap();
        assert_eq!(launch.cwd, PathBuf::from("/x"));
        for (id, path) in [("node", "/tmp/evil"), ("deno", "/bin/node")] {
            let error = session.launch(&spec(id, path)).unwrap_err();
            assert!(error.to_string().contains("Scan for runtimes again"));
        }
    }

    #[test]
    fn shutdown_deletes_the_run_folder() {
        let mut session = Session::new(vec![fake_node()], test_packages()).unwrap();
        let dir = session.dir.path().to_path_buf();
        assert!(dir.is_dir());
        session.stop_runners();
        assert!(
            dir.is_dir(),
            "stopping runners keeps the folder for the next run"
        );
        session.shutdown();
        assert!(!dir.exists());
    }

    #[test]
    fn environment_values_never_show_in_debug_output() {
        let env = EnvVars(vec![("API_KEY".into(), "s3cret".into())]);
        let mut with_env = spec("node", "/bin/node");
        with_env.env = env.clone();
        for text in [format!("{env:?}"), format!("{with_env:?}")] {
            assert!(
                text.contains("API_KEY") && !text.contains("s3cret"),
                "{text}"
            );
        }
    }

    #[test]
    fn syntax_errors_are_reported_without_starting_anything() {
        let mut session = Session::new(vec![fake_node()], test_packages()).unwrap();
        let mut bad = spec("node", "/bin/node");
        bad.code = "let = ;".into();
        let start = session.run(&bad, Arc::new(|_| {})).unwrap();
        let RunStart::SyntaxError { problems } = start else {
            panic!("expected a syntax error, got {start:?}");
        };
        assert_eq!(problems[0].line, 1);
        assert!(session.tabs.is_empty());
    }

    #[test]
    fn expanding_without_a_run_says_the_run_is_over() {
        let mut session = Session::new(vec![], test_packages()).unwrap();
        let error = session.expand("t", 1, 1).unwrap_err();
        assert!(matches!(error, SessionError::RunOver));
        assert!(error.to_string().contains("Run the code again"));
    }
}
