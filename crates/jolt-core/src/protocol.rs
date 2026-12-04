//! The run protocol between Jolt and the harness inside the user's runtime.
//!
//! Why it exists: this is the one definition of every message that crosses the
//! process boundary. The TypeScript copy in `packages/protocol/src/protocol.ts`
//! is generated from these types by ts-rs during `cargo test`; never edit it.
//! Talks to: the harness (`packages/harness/harness.mjs`), which writes events
//! to stdout and reads commands from stdin, and `supervisor`, which owns the pipes.
//!
//! Framing (ADR 0007): every event is one stdout line made of a marker, compact
//! JSON and `\n`. The marker is `0x1E`, a per-process secret nonce (32 hex
//! characters) and another `0x1E`. Anything else on stdout is user output.
//! Commands go the other way on stdin as plain JSON lines.
//! Reference with examples: `docs/reference/protocol.md`.
//!
//! Over 300 lines on purpose: it is the whole contract in one place, mostly
//! doc comments that become the TypeScript documentation.

use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::fmt;
use std::hash::{BuildHasher, Hasher};
use ts_rs::TS;

/// Protocol version. Bump the major on any incompatible change; the harness
/// reports its version in [`Event::Ready`] and the supervisor refuses others.
pub const PROTOCOL_VERSION: u32 = 2;

/// Environment variable that carries the frame nonce to the harness.
pub const NONCE_ENV: &str = "JOLT_FRAME_NONCE";

/// The ASCII record separator that brackets the nonce in each frame marker.
const SEPARATOR: char = '\u{1e}';

/// A message from Jolt to the harness, sent on stdin as one JSON line.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum Command {
    /// Run one instrumented ES module. A runner process runs exactly one module.
    #[serde(rename_all = "camelCase")]
    Run {
        /// Identifies this run in every event it causes.
        run_id: u32,
        /// Absolute path of the instrumented module to import.
        module_path: String,
        /// Directory that `require`, `__filename` and `__dirname` refer to.
        base_dir: String,
        /// File name shown to the user, for example `scratch.ts`.
        filename: String,
        /// Most values recorded per line before further ones are only counted.
        loop_cap: u32,
    },
    /// Ask for one more level of a value that was cut short (see `handle` fields).
    #[serde(rename_all = "camelCase")]
    Expand {
        /// The run whose value is being expanded.
        run_id: u32,
        /// Handle from a truncated [`Preview`].
        handle: u32,
    },
}

/// A message from the harness (or, for the last two variants, from the supervisor).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum Event {
    /// First event from a harness: it is loaded and waiting for a command.
    #[serde(rename_all = "camelCase")]
    Ready {
        /// The harness's [`PROTOCOL_VERSION`].
        protocol: u32,
        /// `node`, `bun` or `deno`.
        runtime: String,
        /// Runtime version as the runtime reports it.
        version: String,
    },
    /// The harness accepted a run command and is importing the module.
    #[serde(rename_all = "camelCase")]
    RunStarted {
        /// The run.
        run_id: u32,
    },
    /// A reported value: a top-level expression, a magic-comment line or a logpoint.
    /// A later value with the same `line`, `column` and `iteration` replaces an
    /// earlier one: a reported promise is sent as pending, then again when it settles.
    #[serde(rename_all = "camelCase")]
    Value {
        /// The run.
        run_id: u32,
        /// 1-based line in the user's original code.
        line: u32,
        /// 1-based column in the user's original code.
        column: u32,
        /// 0-based count of earlier values from this line in this run (loops).
        iteration: u32,
        /// `true` when the user asked for this line (magic comment or logpoint).
        explicit: bool,
        /// The value.
        value: Preview,
    },
    /// A `console.*` call, or a write to `process.stdout`/`stderr`.
    #[serde(rename_all = "camelCase")]
    Console {
        /// The run.
        run_id: u32,
        /// Console method (`log`, `warn`, `table`, …) or `stdout`/`stderr` for stream writes.
        method: String,
        /// Original line, when known.
        line: Option<u32>,
        /// The arguments.
        args: Vec<Preview>,
    },
    /// An exception: thrown at top level, or uncaught later (timers, promises).
    #[serde(rename_all = "camelCase")]
    Error {
        /// The run.
        run_id: u32,
        /// What was thrown, with positions mapped to the original code by the supervisor.
        error: ErrorInfo,
    },
    /// Reply to [`Command::Expand`].
    #[serde(rename_all = "camelCase")]
    Expanded {
        /// The run.
        run_id: u32,
        /// The handle that was expanded.
        handle: u32,
        /// One more level of the value.
        value: Preview,
    },
    /// The module finished evaluating, including top-level `await`. Settled
    /// promises, timers and late console output can still send events after it.
    #[serde(rename_all = "camelCase")]
    Finished {
        /// The run.
        run_id: u32,
        /// Wall-clock time inside the harness, in milliseconds.
        duration_ms: f64,
        /// Lines that produced more values than `loop_cap`.
        capped: Vec<CappedLine>,
    },
    /// Supervisor only: text the user's code wrote straight to stdout or stderr.
    #[serde(rename_all = "camelCase")]
    Output {
        /// The run.
        run_id: u32,
        /// Which stream.
        stream: Stream,
        /// The text, without the trailing newline.
        text: String,
    },
    /// Supervisor only: the run's process was stopped before it finished.
    #[serde(rename_all = "camelCase")]
    Stopped {
        /// The run.
        run_id: u32,
        /// Why.
        reason: StopReason,
    },
}

/// A line that produced more values than the loop cap.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub struct CappedLine {
    /// 1-based original line.
    pub line: u32,
    /// How many values the line produced in total.
    pub count: u32,
}

/// Which output stream raw text came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum Stream {
    /// Standard output.
    Stdout,
    /// Standard error.
    Stderr,
}

/// Why a run stopped early.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum StopReason {
    /// The user pressed Stop or started a newer run.
    User,
    /// The run exceeded the wall-clock timeout.
    #[serde(rename_all = "camelCase")]
    Timeout {
        /// The limit that was exceeded, in milliseconds.
        limit_ms: u32,
    },
    /// The run wrote output faster than the flood limit allows.
    #[serde(rename_all = "camelCase")]
    Flood {
        /// The limit, in bytes per second.
        limit_bytes_per_sec: u32,
    },
    /// The runtime process exited on its own.
    #[serde(rename_all = "camelCase")]
    Crashed {
        /// Exit code, when the OS reports one.
        exit_code: Option<i32>,
    },
}

/// A thrown value that is an `Error` (or looks like one).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub struct ErrorInfo {
    /// `TypeError`, `SyntaxError`, … or `Error` for non-Error throws.
    pub name: String,
    /// The message.
    pub message: String,
    /// Stack trace text. The harness sends the runtime's text; the supervisor
    /// rewrites frames in the run's module to original lines.
    pub stack: Option<String>,
    /// 1-based original line of the innermost frame in the user's code, filled by the supervisor.
    pub line: Option<u32>,
    /// 1-based original column of that frame, filled by the supervisor.
    pub column: Option<u32>,
}

/// A serialized JavaScript value: depth-limited, cycle-safe and size-capped.
///
/// Containers cut short carry a `handle`; send [`Command::Expand`] with it to
/// get the next level.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum Preview {
    /// `undefined`.
    Undefined,
    /// `null`.
    Null,
    /// `true` or `false`.
    Boolean {
        /// The value.
        value: bool,
    },
    /// A number, as JavaScript prints it, so `NaN`, `Infinity` and `-0` survive JSON.
    Number {
        /// For example `"42"`, `"-0"`, `"NaN"`.
        value: String,
    },
    /// A BigInt, as decimal digits.
    Bigint {
        /// For example `"9007199254740993"`.
        value: String,
    },
    /// A string, possibly cut short.
    String {
        /// The (possibly truncated) text.
        value: String,
        /// Full length in UTF-16 code units; larger than `value` when truncated.
        length: u32,
    },
    /// A symbol.
    Symbol {
        /// Its description, if any.
        description: Option<String>,
    },
    /// A function or class.
    Function {
        /// Its name, or an empty string.
        name: String,
        /// What kind of function it is.
        flavor: FunctionFlavor,
    },
    /// An array.
    Array {
        /// Full length.
        length: u32,
        /// The first items.
        items: Vec<Preview>,
        /// Present when items were left out.
        handle: Option<u32>,
    },
    /// A typed array such as `Uint8Array`.
    #[serde(rename_all = "camelCase")]
    TypedArray {
        /// Constructor name.
        constructor: String,
        /// Full length.
        length: u32,
        /// The first items.
        items: Vec<Preview>,
        /// Present when items were left out.
        handle: Option<u32>,
    },
    /// A plain object or class instance.
    Object {
        /// Constructor name, or `None` for `Object.create(null)`.
        constructor: Option<String>,
        /// Own enumerable properties, first ones only.
        entries: Vec<Entry>,
        /// Present when properties were left out.
        handle: Option<u32>,
    },
    /// A `Map`.
    Map {
        /// Full size.
        size: u32,
        /// The first entries.
        entries: Vec<MapEntry>,
        /// Present when entries were left out.
        handle: Option<u32>,
    },
    /// A `Set`.
    Set {
        /// Full size.
        size: u32,
        /// The first items.
        items: Vec<Preview>,
        /// Present when items were left out.
        handle: Option<u32>,
    },
    /// A `Date`.
    Date {
        /// ISO 8601 text, or `None` for an invalid date.
        iso: Option<String>,
    },
    /// A regular expression.
    Regexp {
        /// The pattern.
        source: String,
        /// The flags.
        flags: String,
    },
    /// An `Error`.
    Error {
        /// The error itself.
        error: ErrorInfo,
    },
    /// A promise. Top-level reported promises are awaited, so their state is settled.
    Promise {
        /// Its state.
        state: PromiseState,
        /// The fulfilled value or rejection reason, when settled.
        value: Option<Box<Preview>>,
    },
    /// A reference back to a value already being printed (a cycle).
    Circular,
    /// A container beyond the depth limit; expand it with the handle.
    Truncated {
        /// Short description such as `Object` or `Array(10)`.
        summary: String,
        /// Handle for [`Command::Expand`].
        handle: u32,
    },
    /// An accessor property, shown without calling the getter.
    Getter,
    /// Anything else (`WeakMap`, `Proxy`-like values, host objects).
    Other {
        /// Short description.
        description: String,
    },
    /// A `fetch` response (BUILD_BRIEF section 3.3, ADR 0024). A response a line
    /// reports is sent again under the same line and iteration once its body is
    /// read from a copy, so the code can still read the original.
    #[serde(rename_all = "camelCase")]
    Response {
        /// HTTP status, such as 200.
        status: u16,
        /// Status text, such as `OK`; often empty over HTTP/2.
        status_text: String,
        /// The final URL, after any redirects.
        url: String,
        /// Headers, in the order the runtime lists them.
        headers: Vec<(String, String)>,
        /// The body, as far as it was read.
        body: ResponseBody,
    },
}

/// How much of a [`Preview::Response`] body is known.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "state", rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum ResponseBody {
    /// Being read; the response is sent again when it is.
    Reading,
    /// Read as text, cut to the string limit.
    Text {
        /// The text, possibly cut short.
        value: String,
        /// Length of the text read, in UTF-16 code units.
        length: u32,
        /// Whether the whole body was read; a body over 1 MiB is not.
        complete: bool,
    },
    /// Not read, and why: binary content, already read by the code, inside
    /// another value, or the read failed.
    NotRead {
        /// Why, in a short sentence.
        reason: String,
    },
}

/// One property of an object preview.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, export_to = "protocol.ts")]
pub struct Entry {
    /// Property key (symbols as `Symbol(desc)`).
    pub key: String,
    /// Property value.
    pub value: Preview,
}

/// One entry of a `Map` preview.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[ts(export, export_to = "protocol.ts")]
pub struct MapEntry {
    /// The key.
    pub key: Preview,
    /// The value.
    pub value: Preview,
}

/// What kind of function a [`Preview::Function`] is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum FunctionFlavor {
    /// An ordinary or arrow function.
    Plain,
    /// An `async` function.
    Async,
    /// A generator function.
    Generator,
    /// An `async` generator function.
    AsyncGenerator,
    /// A class.
    Class,
}

/// The state of a promise.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "protocol.ts")]
pub enum PromiseState {
    /// Not settled yet.
    Pending,
    /// Resolved with a value.
    Fulfilled,
    /// Rejected with a reason.
    Rejected,
}

/// A problem reading the harness's output.
#[derive(Debug)]
pub enum ProtocolError {
    /// A framed line did not contain a valid event.
    BadEvent {
        /// The JSON text, shortened.
        json: String,
        /// What serde reported.
        reason: String,
    },
}

impl fmt::Display for ProtocolError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ProtocolError::BadEvent { json, reason } => write!(
                f,
                "the harness sent an event Jolt could not read ({reason}): {json}. \
                 This is a bug in Jolt; please report it with the code you ran."
            ),
        }
    }
}

impl std::error::Error for ProtocolError {}

/// One stdout line, split into user text and (at most one) framed event.
#[derive(Debug, PartialEq, Eq)]
pub enum StdoutLine<'a> {
    /// The whole line is user output.
    Text(&'a str),
    /// The line holds a frame. `before` is user output that preceded it on
    /// the same line (the user wrote text without a trailing newline).
    Frame {
        /// User text before the marker; often empty.
        before: &'a str,
        /// The event JSON after the marker.
        json: &'a str,
    },
}

/// Creates a fresh 128-bit frame nonce as 32 lowercase hex characters.
///
/// `RandomState` is seeded from the operating system's random source, which
/// is unpredictable enough here: the nonce stops accidental or casual forgery
/// of events by user code, and is not a security boundary (ADR 0007).
pub fn new_nonce() -> String {
    let mut out = String::with_capacity(32);
    for salt in [0x6a6f_6c74_u64, 0x6e6f_6e63_u64] {
        let mut hasher = RandomState::new().build_hasher();
        hasher.write_u64(salt);
        out.push_str(&format!("{:016x}", hasher.finish()));
    }
    out
}

/// The marker that starts every frame for this nonce.
pub fn frame_marker(nonce: &str) -> String {
    format!("{SEPARATOR}{nonce}{SEPARATOR}")
}

/// Builds a frame line for an event. The harness does the same in JavaScript;
/// this is used by tests and documentation.
pub fn encode_frame(nonce: &str, event: &Event) -> String {
    let json = serde_json::to_string(event).expect("protocol events always serialize");
    format!("{}{json}\n", frame_marker(nonce))
}

/// Splits one stdout line (without its newline) using this runner's nonce.
pub fn split_line<'a>(nonce: &str, line: &'a str) -> StdoutLine<'a> {
    let marker = frame_marker(nonce);
    match line.find(&marker) {
        Some(at) => StdoutLine::Frame {
            before: &line[..at],
            json: &line[at + marker.len()..],
        },
        None => StdoutLine::Text(line),
    }
}

/// Parses the JSON of one framed event.
pub fn parse_event(json: &str) -> Result<Event, ProtocolError> {
    serde_json::from_str(json).map_err(|e| ProtocolError::BadEvent {
        json: json.chars().take(200).collect(),
        reason: e.to_string(),
    })
}

/// Encodes a command as one stdin line, including the trailing newline.
pub fn encode_command(command: &Command) -> String {
    let json = serde_json::to_string(command).expect("protocol commands always serialize");
    format!("{json}\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    const NONCE: &str = "0123456789abcdef0123456789abcdef";

    #[test]
    fn nonces_are_32_hex_chars_and_differ() {
        let a = new_nonce();
        let b = new_nonce();
        assert_eq!(a.len(), 32);
        assert!(a.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(a, b);
    }

    #[test]
    fn a_frame_round_trips_through_split_and_parse() {
        let event = Event::RunStarted { run_id: 7 };
        let line = encode_frame(NONCE, &event);
        let StdoutLine::Frame { before, json } = split_line(NONCE, line.trim_end_matches('\n'))
        else {
            panic!("expected a frame");
        };
        assert_eq!(before, "");
        assert_eq!(parse_event(json).unwrap(), event);
    }

    #[test]
    fn user_text_before_a_frame_is_kept_as_text() {
        let line = format!(
            "partial{}{{\"type\":\"runStarted\",\"runId\":1}}",
            frame_marker(NONCE)
        );
        assert_eq!(
            split_line(NONCE, &line),
            StdoutLine::Frame {
                before: "partial",
                json: r#"{"type":"runStarted","runId":1}"#
            }
        );
    }

    #[test]
    fn forged_frames_without_the_nonce_are_plain_text() {
        let fake = "ffffffffffffffffffffffffffffffff";
        for line in [
            r#"{"type":"runStarted","runId":1}"#.to_string(),
            format!("\u{1e}{fake}\u{1e}{{\"type\":\"runStarted\",\"runId\":1}}"),
            "\u{1e}\u{1e}".to_string(),
        ] {
            assert_eq!(split_line(NONCE, &line), StdoutLine::Text(&line));
        }
    }

    #[test]
    fn events_use_camel_case_tags_and_fields() {
        let json = serde_json::to_string(&Event::Value {
            run_id: 1,
            line: 2,
            column: 3,
            iteration: 0,
            explicit: false,
            value: Preview::Number { value: "-0".into() },
        })
        .unwrap();
        assert_eq!(
            json,
            r#"{"type":"value","runId":1,"line":2,"column":3,"iteration":0,"explicit":false,"value":{"kind":"number","value":"-0"}}"#
        );
    }

    #[test]
    fn commands_encode_as_one_line() {
        let line = encode_command(&Command::Expand {
            run_id: 3,
            handle: 9,
        });
        assert_eq!(line, "{\"type\":\"expand\",\"runId\":3,\"handle\":9}\n");
    }

    #[test]
    fn bad_json_gives_an_actionable_error() {
        let err = parse_event(r#"{"type":"nope"}"#).unwrap_err();
        assert!(err.to_string().contains("please report it"));
    }

    #[test]
    fn nested_previews_parse() {
        let json = r#"{"kind":"object","constructor":"Point","entries":[{"key":"x","value":{"kind":"number","value":"1"}},{"key":"self","value":{"kind":"circular"}}],"handle":null}"#;
        let p: Preview = serde_json::from_str(json).unwrap();
        let Preview::Object { entries, .. } = p else {
            panic!("expected object")
        };
        assert_eq!(entries[1].value, Preview::Circular);
    }
}
