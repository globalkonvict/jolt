//! Every fixed piece of text the CLI prints, in one place for later translation.
//!
//! Why it exists: AGENTS.md keeps user-facing strings in one module per surface.
//! Talks to: `main` and `run`. Messages built by `jolt-core` (errors) come from there.

use jolt_core::product::product;

/// The `--help` output.
pub fn help() -> String {
    let p = product();
    format!(
        "{name} — {description}\n\n\
         Usage:\n  \
         {cli} run <file> [options]   Run a JavaScript or TypeScript file and print each line's result\n  \
         {cli} runtimes [--json]      List the Node.js, Bun and Deno installs {name} can use\n  \
         {cli} --help                 Show this help\n  \
         {cli} --version              Show the version\n\n\
         Options for run:\n  \
         --runtime <node|bun|deno>  Runtime to use (default: the first supported one found)\n  \
         --timeout <ms>             Stop the run after this many milliseconds (default: 5000)\n  \
         --json                     Print every event as one JSON line instead of the listing\n\n\
         Mark a line with a trailing //? to see its value inside functions and loops.\n",
        name = p.name,
        description = p.description,
        cli = p.cli_name,
    )
}

/// Printed after a usage error.
pub fn see_help() -> String {
    format!("Run `{} --help` to see the commands.", product().cli_name)
}

/// Printed when no supported runtime is installed.
pub const NO_RUNTIME: &str = "No supported JavaScript runtime was found. Install Node.js 22.12 or newer, \
    Bun 1.2 or newer, or Deno 2.0 or newer, then check with `jolt runtimes`.";

/// Printed when `--runtime` names a runtime that is not installed or too old.
pub fn runtime_missing(id: &str) -> String {
    format!(
        "`{id}` is not installed, or is too old to use. Run `jolt runtimes` to see what was found."
    )
}

/// Printed when `--runtime` names a runtime Jolt does not know.
pub fn runtime_unknown(id: &str) -> String {
    format!("`{id}` is not a runtime Jolt knows. Use node, bun or deno.")
}

/// The support column of `jolt runtimes`.
pub fn support(minimum: Option<&str>) -> String {
    match minimum {
        None => "supported".into(),
        Some(min) => format!("too old: needs {min} or newer"),
    }
}

/// The line shown when a run was stopped.
pub fn stopped(reason: &jolt_core::protocol::StopReason) -> String {
    use jolt_core::protocol::StopReason;
    match reason {
        StopReason::User => "stopped: interrupted".into(),
        StopReason::Timeout { limit_ms } => {
            format!("stopped: still running after {limit_ms} ms (raise the limit with --timeout)")
        }
        StopReason::Flood {
            limit_bytes_per_sec,
        } => {
            format!(
                "stopped: printed more than {} KiB in one second",
                limit_bytes_per_sec / 1024
            )
        }
        StopReason::Crashed {
            exit_code: Some(code),
        } => format!("stopped: the process exited with code {code}"),
        StopReason::Crashed { exit_code: None } => "stopped: the process was killed".into(),
    }
}

/// Heading of the section with output that belongs to no line.
pub const CONSOLE_HEADING: &str = "console:";
