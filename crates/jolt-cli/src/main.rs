//! The `jolt` command-line binary.
//!
//! Why it exists: the CLI runs code through the same core crates as the desktop
//! app, so it doubles as the main integration-test surface (BUILD_BRIEF section 3.3).
//! Talks to: `jolt-core` (and, from M1, `jolt-transform`). Argument parsing is
//! hand-written because the command surface is tiny; see ADR 0009.
#![deny(missing_docs)]

use jolt_core::product::product;
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        None | Some("-h" | "--help" | "help") => {
            print!("{}", help_text());
            ExitCode::SUCCESS
        }
        Some("-V" | "--version") => {
            println!("{} {}", product().cli_name, env!("CARGO_PKG_VERSION"));
            ExitCode::SUCCESS
        }
        Some(other) => {
            eprintln!(
                "error: unknown command `{other}`.\nRun `{} --help` to see the available commands.",
                product().cli_name
            );
            ExitCode::from(2)
        }
    }
}

/// Builds the `--help` output from the product identity.
fn help_text() -> String {
    let p = product();
    format!(
        "{name} — {description}\n\nUsage:\n  {cli} --help       Show this help\n  {cli} --version    Show the version\n",
        name = p.name,
        description = p.description,
        cli = p.cli_name,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn help_names_the_binary_and_its_flags() {
        let help = help_text();
        assert!(help.contains(&product().cli_name));
        assert!(help.contains("--version"));
    }
}
