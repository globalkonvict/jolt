//! The `jolt` command-line binary.
//!
//! Why it exists: the CLI runs code through the same core crates as the desktop
//! app, so it doubles as the main integration-test surface (BUILD_BRIEF section 3.3).
//! Talks to: `jolt-core` (runtimes, supervisor) and `jolt-transform`.
//! Argument parsing is hand-written because the command surface is tiny (ADR 0011).
#![deny(missing_docs)]

mod args;
mod format;
mod run;
mod text;

use args::Cli;
use jolt_core::product::product;
use jolt_core::runtimes::{DetectOptions, Support, detect};
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args::parse(&args) {
        Ok(Cli::Help) => {
            print!("{}", text::help());
            ExitCode::SUCCESS
        }
        Ok(Cli::Version) => {
            println!("{} {}", product().cli_name, env!("CARGO_PKG_VERSION"));
            ExitCode::SUCCESS
        }
        Ok(Cli::Runtimes { json }) => runtimes(json),
        Ok(Cli::Run {
            file,
            runtime,
            timeout_ms,
            json,
        }) => run::run(&file, runtime.as_deref(), timeout_ms, json),
        Err(message) => {
            eprintln!("error: {message}\n{}", text::see_help());
            ExitCode::from(2)
        }
    }
}

/// `jolt runtimes`: what detection found, one per line or as JSON.
fn runtimes(json: bool) -> ExitCode {
    let found = detect(&DetectOptions::default());
    if json {
        println!(
            "{}",
            serde_json::to_string_pretty(&found).expect("runtimes always serialize")
        );
    } else if found.is_empty() {
        eprintln!("{}", text::NO_RUNTIME);
    } else {
        for runtime in &found {
            let minimum = match &runtime.support {
                Support::Supported => None,
                Support::TooOld { minimum } => Some(minimum.to_string()),
            };
            println!(
                "{:<5} {:<9} {}  ({}, {})",
                runtime.id,
                runtime.version.to_string(),
                runtime.path.display(),
                runtime.found_by,
                text::support(minimum.as_deref())
            );
        }
    }
    if found.iter().any(|r| r.support == Support::Supported) {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn help_names_the_binary_and_its_commands() {
        let help = text::help();
        assert!(help.contains(&product().cli_name));
        assert!(help.contains("run <file>") && help.contains("--version") && help.contains("//?"));
    }
}
