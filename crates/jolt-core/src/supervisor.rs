//! Starts runner processes, talks to them, and stops them.
//!
//! Why it exists: user code can loop forever, flood its output, start child
//! processes or crash, and none of that may block or take down Jolt
//! (BUILD_BRIEF section 6.4). The rules are in ADR 0016.
//! Talks to: the runtime process (stdin commands, stdout frames, stderr text)
//! through `process-wrap`; `protocol` for framing. It knows nothing about source
//! maps: callers map error positions with `stacks`.
//!
//! Over 300 lines on purpose: one runner state machine, whose states and
//! transitions are easier to check side by side than split across files.

use crate::protocol::{
    self, Command as Message, Event, NONCE_ENV, PROTOCOL_VERSION, StdoutLine, StopReason, Stream,
};
#[cfg(windows)]
use process_wrap::std::JobObject;
#[cfg(unix)]
use process_wrap::std::ProcessGroup;
use process_wrap::std::{ChildWrapper, CommandWrap, KillOnDrop};
use std::collections::VecDeque;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{ChildStdin, Command, Stdio};
use std::sync::mpsc::{Receiver, RecvTimeoutError, SyncSender, sync_channel};
use std::time::{Duration, Instant};
use std::{fmt, thread};

/// Default wall-clock limit from the `run` command to `finished`.
pub const DEFAULT_TIMEOUT: Duration = Duration::from_millis(5_000);
/// Default output limit, in bytes per second of stdout plus stderr.
pub const DEFAULT_FLOOD_LIMIT: u32 = 4 * 1024 * 1024;
/// Default number of values one line may report per run.
pub const DEFAULT_LOOP_CAP: u32 = 100;
/// Longer lines are split; the flood limit stops a runner long before memory matters.
const MAX_LINE: u64 = 1024 * 1024;
/// How often the supervisor checks whether the runner exited while it waits for output.
const POLL: Duration = Duration::from_millis(10);
/// How long output may keep arriving after the runner exited (from killed grandchildren).
const EXIT_GRACE: Duration = Duration::from_millis(200);

/// How to start and police a runner.
#[derive(Debug, Clone)]
pub struct RunnerOptions {
    /// Working directory for user code (`process.cwd()`), normally the user's folder.
    pub cwd: PathBuf,
    /// Stop the runner when it writes more than this many bytes in one second.
    pub flood_limit_bytes_per_sec: u32,
    /// How long the runtime may take to load the harness and send `ready`.
    pub start_timeout: Duration,
}

impl RunnerOptions {
    /// Default limits, with user code running in `cwd`.
    pub fn new(cwd: &Path) -> Self {
        RunnerOptions {
            cwd: cwd.to_path_buf(),
            flood_limit_bytes_per_sec: DEFAULT_FLOOD_LIMIT,
            start_timeout: Duration::from_secs(10),
        }
    }
}

/// One run: which module to import and how the user's code sees its location.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunRequest {
    /// Identifies the run in every event.
    pub run_id: u32,
    /// The instrumented module, in a `RunDir`.
    pub module_path: PathBuf,
    /// The user's folder: what `require` and `__dirname` refer to.
    pub base_dir: PathBuf,
    /// The user's file name, for example `scratch.ts`.
    pub filename: String,
    /// Values recorded per line before further ones are only counted.
    pub loop_cap: u32,
}

/// What [`Runner::next`] saw.
#[derive(Debug, PartialEq)]
pub enum Next {
    /// An event from the harness, or `output`/`stopped` from the supervisor.
    Event(Event),
    /// The runner process has exited and all its output has been read.
    Exited {
        /// Exit code, when the process exited normally.
        code: Option<i32>,
    },
    /// The deadline passed with nothing to report.
    Deadline,
}

/// A problem starting or talking to a runner.
#[derive(Debug)]
pub enum SuperviseError {
    /// The runtime executable could not be started.
    Spawn {
        /// The executable.
        program: String,
        /// What the operating system said.
        source: io::Error,
    },
    /// The runtime started but the harness never said it was ready.
    NotReady {
        /// What happened, with any output the runtime printed.
        detail: String,
    },
    /// The harness speaks another protocol version.
    WrongProtocol {
        /// The version it reported.
        found: u32,
    },
    /// The harness sent something that is not a valid event.
    Protocol(protocol::ProtocolError),
    /// Writing a command failed, usually because the runner has exited.
    Io(io::Error),
}

impl fmt::Display for SuperviseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SuperviseError::Spawn { program, source } => write!(
                f,
                "could not start {program}: {source}. Check that the runtime is installed and runs from a terminal."
            ),
            SuperviseError::NotReady { detail } => {
                write!(
                    f,
                    "the runtime started but did not get ready to run code: {detail}"
                )
            }
            SuperviseError::WrongProtocol { found } => write!(
                f,
                "the harness speaks protocol {found} but this Jolt speaks {PROTOCOL_VERSION}. Reinstall Jolt."
            ),
            SuperviseError::Protocol(error) => error.fmt(f),
            SuperviseError::Io(error) => write!(
                f,
                "lost contact with the runner ({error}). Run the code again."
            ),
        }
    }
}

impl std::error::Error for SuperviseError {}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum State {
    Idle,
    Running,
    Finished,
    Stopped,
    Exited,
}

enum Incoming {
    Line(Stream, String),
    Closed,
}

/// One runtime process running the harness. Dropping it kills the process and
/// everything it started.
pub struct Runner {
    child: Box<dyn ChildWrapper>,
    stdin: Option<ChildStdin>,
    incoming: Receiver<Incoming>,
    nonce: String,
    open_streams: u8,
    flood_limit: u32,
    window: (Instant, u64),
    run_id: u32,
    state: State,
    exit: Option<(Option<i32>, Instant)>,
    pending: VecDeque<Next>,
    runtime: String,
    version: String,
}

impl Runner {
    /// Starts `command` (from `RuntimeAdapter::run_command`) and waits until the harness is ready.
    pub fn start(mut command: Command, options: &RunnerOptions) -> Result<Runner, SuperviseError> {
        let nonce = protocol::new_nonce();
        let program = command.get_program().to_string_lossy().into_owned();
        command.current_dir(&options.cwd).env(NONCE_ENV, &nonce);
        command
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        let mut wrap = CommandWrap::from(command);
        #[cfg(unix)]
        wrap.wrap(ProcessGroup::leader());
        #[cfg(windows)]
        wrap.wrap(JobObject);
        wrap.wrap(KillOnDrop);
        let mut child = wrap
            .spawn()
            .map_err(|source| SuperviseError::Spawn { program, source })?;
        let (sender, incoming) = sync_channel(256);
        read_lines(child.stdout().take(), Stream::Stdout, sender.clone());
        read_lines(child.stderr().take(), Stream::Stderr, sender);
        let mut runner = Runner {
            stdin: child.stdin().take(),
            child,
            incoming,
            nonce,
            open_streams: 2,
            flood_limit: options.flood_limit_bytes_per_sec,
            window: (Instant::now(), 0),
            run_id: 0,
            state: State::Idle,
            exit: None,
            pending: VecDeque::new(),
            runtime: String::new(),
            version: String::new(),
        };
        runner.wait_ready(options.start_timeout)?;
        Ok(runner)
    }

    /// The runtime's id and version, as the harness reported them in `ready`.
    pub fn runtime(&self) -> (&str, &str) {
        (&self.runtime, &self.version)
    }

    /// Sends the one run this runner exists for.
    pub fn run(&mut self, request: &RunRequest) -> Result<(), SuperviseError> {
        self.run_id = request.run_id;
        self.state = State::Running;
        self.send(&Message::Run {
            run_id: request.run_id,
            module_path: request.module_path.to_string_lossy().into_owned(),
            base_dir: request.base_dir.to_string_lossy().into_owned(),
            filename: request.filename.clone(),
            loop_cap: request.loop_cap,
        })
    }

    /// Asks for one more level of a truncated value.
    pub fn expand(&mut self, handle: u32) -> Result<(), SuperviseError> {
        self.send(&Message::Expand {
            run_id: self.run_id,
            handle,
        })
    }

    /// Closes the runner's input. After `finished` it then exits on its own once
    /// its timers and other pending work are done, as `node file.js` would (ADR 0013).
    pub fn close_input(&mut self) {
        self.stdin = None;
    }

    /// Whether the runner's process has ended, for example killed from outside while it waited.
    pub fn has_exited(&mut self) -> bool {
        self.exit.is_some() || !matches!(self.child.try_wait(), Ok(None))
    }

    /// Kills the runner and everything it started, and returns the `stopped` event.
    pub fn stop(&mut self, reason: StopReason) -> Event {
        // The group may already be gone; there is nothing more to do then.
        let _ = self.child.start_kill();
        self.stdin = None;
        self.state = State::Stopped;
        Event::Stopped {
            run_id: self.run_id,
            reason,
        }
    }

    /// Waits for the next thing to report, until `deadline`. Never blocks past it,
    /// whatever the user's code does.
    pub fn next(&mut self, deadline: Instant) -> Result<Next, SuperviseError> {
        loop {
            if let Some(next) = self.pending.pop_front() {
                return Ok(next);
            }
            if let (State::Exited, Some((code, _))) = (self.state, self.exit) {
                return Ok(Next::Exited { code });
            }
            let wait = deadline.saturating_duration_since(Instant::now()).min(POLL);
            let quiet = match self.incoming.recv_timeout(wait) {
                Ok(Incoming::Line(stream, text)) => {
                    self.on_line(stream, text)?;
                    false
                }
                Ok(Incoming::Closed) => {
                    self.open_streams -= 1;
                    true
                }
                Err(RecvTimeoutError::Timeout) => true,
                Err(RecvTimeoutError::Disconnected) => {
                    self.open_streams = 0;
                    true
                }
            };
            if quiet {
                self.check_exit();
            }
            if self.pending.is_empty() && Instant::now() >= deadline {
                return Ok(Next::Deadline);
            }
        }
    }

    fn wait_ready(&mut self, timeout: Duration) -> Result<(), SuperviseError> {
        let deadline = Instant::now() + timeout;
        let mut printed = String::new();
        loop {
            match self.next(deadline)? {
                Next::Event(Event::Ready {
                    protocol,
                    runtime,
                    version,
                }) => {
                    if protocol != PROTOCOL_VERSION {
                        return Err(SuperviseError::WrongProtocol { found: protocol });
                    }
                    (self.runtime, self.version) = (runtime, version);
                    return Ok(());
                }
                Next::Event(Event::Output { text, .. }) => printed.push_str(&format!("\n{text}")),
                Next::Event(_) => {}
                Next::Exited { code } => {
                    let detail = format!("it exited with code {code:?}.{printed}");
                    return Err(SuperviseError::NotReady { detail });
                }
                Next::Deadline => {
                    self.stop(StopReason::User);
                    let detail = format!("no answer within {} s.{printed}", timeout.as_secs());
                    return Err(SuperviseError::NotReady { detail });
                }
            }
        }
    }

    fn on_line(&mut self, stream: Stream, text: String) -> Result<(), SuperviseError> {
        if matches!(self.state, State::Stopped | State::Exited) {
            return Ok(()); // Leftovers from a run already reported as stopped.
        }
        if self.flooded(text.len() + 1) {
            let limit_bytes_per_sec = self.flood_limit;
            let event = self.stop(StopReason::Flood {
                limit_bytes_per_sec,
            });
            self.pending.push_back(Next::Event(event));
            return Ok(());
        }
        let line = match stream {
            Stream::Stderr => StdoutLine::Text(&text),
            Stream::Stdout => protocol::split_line(&self.nonce, &text),
        };
        match line {
            StdoutLine::Text(text) => self.push_output(stream, text),
            StdoutLine::Frame { before, json } => {
                self.push_output(stream, before);
                let event = protocol::parse_event(json).map_err(SuperviseError::Protocol)?;
                if matches!(event, Event::Finished { .. }) && self.state == State::Running {
                    self.state = State::Finished;
                }
                self.pending.push_back(Next::Event(event));
            }
        }
        Ok(())
    }

    fn push_output(&mut self, stream: Stream, text: &str) {
        if !text.is_empty() {
            let event = Event::Output {
                run_id: self.run_id,
                stream,
                text: text.to_string(),
            };
            self.pending.push_back(Next::Event(event));
        }
    }

    /// Counts bytes in a one-second window and says whether the limit is exceeded.
    fn flooded(&mut self, bytes: usize) -> bool {
        let now = Instant::now();
        if now.duration_since(self.window.0) >= Duration::from_secs(1) {
            self.window = (now, 0);
        }
        self.window.1 += bytes as u64;
        self.window.1 > u64::from(self.flood_limit)
    }

    /// Notices that the runner exited, cleans up what it left behind, and
    /// queues `stopped` (if a run was cut short) and `Exited` once output has drained.
    fn check_exit(&mut self) {
        if self.exit.is_none()
            && let Ok(Some(status)) = self.child.try_wait()
        {
            // Grandchildren may still hold the output pipes open; they go with the group.
            let _ = self.child.start_kill();
            self.exit = Some((status.code(), Instant::now() + EXIT_GRACE));
        }
        let Some((code, grace_end)) = self.exit else {
            return;
        };
        if self.state != State::Exited && (self.open_streams == 0 || Instant::now() >= grace_end) {
            if self.state == State::Running {
                let reason = StopReason::Crashed { exit_code: code };
                self.pending.push_back(Next::Event(Event::Stopped {
                    run_id: self.run_id,
                    reason,
                }));
            }
            self.state = State::Exited;
        }
    }

    fn send(&mut self, message: &Message) -> Result<(), SuperviseError> {
        let stdin = self.stdin.as_mut().ok_or_else(|| {
            SuperviseError::Io(io::Error::new(
                io::ErrorKind::BrokenPipe,
                "the runner's input is closed",
            ))
        })?;
        let line = protocol::encode_command(message);
        stdin
            .write_all(line.as_bytes())
            .and_then(|()| stdin.flush())
            .map_err(SuperviseError::Io)
    }
}

/// Moves lines from one output pipe into the channel on a thread of its own,
/// so a runner that never writes a newline cannot block the supervisor.
fn read_lines<R: Read + Send + 'static>(
    source: Option<R>,
    stream: Stream,
    sender: SyncSender<Incoming>,
) {
    let Some(source) = source else {
        let _ = sender.send(Incoming::Closed);
        return;
    };
    thread::spawn(move || {
        let mut reader = BufReader::new(source);
        let mut buffer = Vec::new();
        loop {
            buffer.clear();
            match reader
                .by_ref()
                .take(MAX_LINE)
                .read_until(b'\n', &mut buffer)
            {
                Ok(0) | Err(_) => break,
                Ok(_) => {
                    if buffer.ends_with(b"\n") {
                        buffer.pop();
                    }
                    if buffer.ends_with(b"\r") {
                        buffer.pop();
                    }
                    let line = String::from_utf8_lossy(&buffer).into_owned();
                    if sender.send(Incoming::Line(stream, line)).is_err() {
                        return;
                    }
                }
            }
        }
        let _ = sender.send(Incoming::Closed);
    });
}
