//! Reads the command line into a [`Cli`] value.
//!
//! Why it exists: the command surface is two subcommands and three flags, so
//! plain matching is shorter and clearer than a parsing crate (ADR 0011).
//! Talks to: `main`, which acts on the result.

use jolt_core::supervisor::DEFAULT_TIMEOUT;
use std::path::PathBuf;

/// What the user asked for.
#[derive(Debug, PartialEq, Eq)]
pub enum Cli {
    /// `--help`, `-h`, `help`, or no arguments.
    Help,
    /// `--version`, `-V`.
    Version,
    /// `runtimes [--json]`.
    Runtimes {
        /// Print JSON instead of a table.
        json: bool,
    },
    /// `run <file> [--runtime <id>] [--timeout <ms>] [--json]`.
    Run {
        /// The file to run.
        file: PathBuf,
        /// Runtime id; `None` picks the first supported one.
        runtime: Option<String>,
        /// Stop the run if it has not ended after this many milliseconds.
        timeout_ms: u32,
        /// Print every event as a JSON line instead of the annotated listing.
        json: bool,
    },
}

/// Parses the arguments after the program name. The error is a message for the user.
pub fn parse(args: &[String]) -> Result<Cli, String> {
    let Some((command, rest)) = args.split_first() else {
        return Ok(Cli::Help);
    };
    match command.as_str() {
        "-h" | "--help" | "help" => Ok(Cli::Help),
        "-V" | "--version" => Ok(Cli::Version),
        "runtimes" => match rest {
            [] => Ok(Cli::Runtimes { json: false }),
            [flag] if flag == "--json" => Ok(Cli::Runtimes { json: true }),
            [other, ..] => Err(format!("unknown option `{other}` for `runtimes`")),
        },
        "run" => parse_run(rest),
        other => Err(format!("unknown command `{other}`")),
    }
}

fn parse_run(args: &[String]) -> Result<Cli, String> {
    let (mut file, mut runtime, mut json) = (None, None, false);
    let mut timeout_ms = DEFAULT_TIMEOUT.as_millis() as u32;
    let mut args = args.iter();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--json" => json = true,
            "--runtime" => {
                let id = value(&mut args, "--runtime")?;
                if jolt_core::runtimes::adapter(id).is_none() {
                    return Err(crate::text::runtime_unknown(id));
                }
                runtime = Some(id.to_string());
            }
            "--timeout" => {
                let text = value(&mut args, "--timeout")?;
                timeout_ms = text.parse().ok().filter(|ms| *ms > 0).ok_or_else(|| {
                    format!(
                        "`--timeout` needs a whole number of milliseconds above 0, not `{text}`"
                    )
                })?;
            }
            flag if flag.starts_with('-') => {
                return Err(format!("unknown option `{flag}` for `run`"));
            }
            path if file.is_none() => file = Some(PathBuf::from(path)),
            extra => {
                return Err(format!(
                    "`run` takes one file, but `{extra}` was given as well"
                ));
            }
        }
    }
    let file = file.ok_or("`run` needs a file to run, for example `run scratch.ts`")?;
    Ok(Cli::Run {
        file,
        runtime,
        timeout_ms,
        json,
    })
}

fn value<'a>(args: &mut std::slice::Iter<'a, String>, flag: &str) -> Result<&'a str, String> {
    args.next()
        .map(String::as_str)
        .ok_or_else(|| format!("`{flag}` needs a value"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse_str(line: &str) -> Result<Cli, String> {
        parse(
            &line
                .split_whitespace()
                .map(String::from)
                .collect::<Vec<_>>(),
        )
    }

    #[test]
    fn commands_and_flags() {
        assert_eq!(parse_str(""), Ok(Cli::Help));
        assert_eq!(parse_str("-V"), Ok(Cli::Version));
        assert_eq!(
            parse_str("runtimes --json"),
            Ok(Cli::Runtimes { json: true })
        );
        assert_eq!(
            parse_str("run a.ts --runtime deno --timeout 900 --json"),
            Ok(Cli::Run {
                file: "a.ts".into(),
                runtime: Some("deno".into()),
                timeout_ms: 900,
                json: true
            })
        );
        assert_eq!(
            parse_str("run a.ts"),
            Ok(Cli::Run {
                file: "a.ts".into(),
                runtime: None,
                timeout_ms: 5_000,
                json: false
            })
        );
    }

    #[test]
    fn mistakes_get_a_message() {
        assert!(parse_str("walk").unwrap_err().contains("unknown command"));
        assert!(parse_str("run").unwrap_err().contains("needs a file"));
        assert!(parse_str("run a.ts b.ts").unwrap_err().contains("one file"));
        assert!(
            parse_str("run a.ts --timeout")
                .unwrap_err()
                .contains("needs a value")
        );
        assert!(
            parse_str("run a.ts --timeout 0")
                .unwrap_err()
                .contains("above 0")
        );
        assert!(
            parse_str("run a.ts --fast")
                .unwrap_err()
                .contains("unknown option")
        );
        assert!(
            parse_str("runtimes --all")
                .unwrap_err()
                .contains("unknown option")
        );
    }
}
