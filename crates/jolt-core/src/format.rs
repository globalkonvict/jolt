//! Code formatting: the embedded dprint TypeScript formatter, or the
//! project's own Prettier or Biome when it has one.
//!
//! Why it exists: format on demand and on save (BUILD_BRIEF section 3.2,
//! ADR 0008).
//! Talks to: `dprint-plugin-typescript`, and the project's tool run by Node.js.

use dprint_plugin_typescript::configuration::{ConfigurationBuilder, QuoteStyle, Semicolons};
use dprint_plugin_typescript::{FormatMemory, FormatTextOptions, format_text};
use process_wrap::std::{CommandWrap, KillOnDrop};
use serde::Deserialize;
use std::fmt;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};
use ts_rs::TS;

/// How long a project formatter may run before it is killed.
const PROJECT_TIMEOUT: Duration = Duration::from_secs(10);

/// Formatter settings, from the app's settings.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "ipc.ts")]
pub struct FormatOptions {
    /// Spaces per indent level (ignored with tabs).
    pub indent_width: u8,
    /// Indent with tabs instead of spaces.
    pub use_tabs: bool,
    /// Preferred maximum line length.
    pub line_width: u32,
    /// End statements with semicolons.
    pub semicolons: bool,
    /// Prefer single quotes over double quotes.
    pub single_quotes: bool,
}

/// Why formatting failed.
#[derive(Debug)]
pub enum FormatError {
    /// The code does not parse.
    Syntax {
        /// The parser's description, including the line.
        detail: String,
    },
    /// The project's tool could not be started.
    Spawn {
        /// What the operating system said.
        detail: String,
    },
    /// The project's tool ran but failed.
    Tool {
        /// The tool's stderr.
        stderr: String,
    },
    /// The project's tool did not finish in time.
    Timeout,
}

impl fmt::Display for FormatError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            FormatError::Syntax { detail } => write!(
                f,
                "the code must parse before it can be formatted. Fix the syntax error and format again: {detail}"
            ),
            FormatError::Spawn { detail } => write!(
                f,
                "could not start the project's formatter: {detail}. Check that Node.js runs from a terminal."
            ),
            FormatError::Tool { stderr } => write!(
                f,
                "the project's formatter failed: {stderr}. Fix the error it reports or its configuration, then format again."
            ),
            FormatError::Timeout => write!(
                f,
                "the project's formatter took longer than {} seconds and was stopped. Try again, or check its configuration.",
                PROJECT_TIMEOUT.as_secs()
            ),
        }
    }
}

impl std::error::Error for FormatError {}

/// Formats `code` with the embedded formatter. `filename` picks TS, TSX, JS or JSX.
pub fn format(code: &str, filename: &str, options: &FormatOptions) -> Result<String, FormatError> {
    let config = ConfigurationBuilder::new()
        .indent_width(options.indent_width)
        .use_tabs(options.use_tabs)
        .line_width(options.line_width)
        .semicolons(if options.semicolons {
            Semicolons::Always
        } else {
            Semicolons::Asi
        })
        .quote_style(if options.single_quotes {
            QuoteStyle::AlwaysSingle
        } else {
            QuoteStyle::AlwaysDouble
        })
        .build();
    let formatted = format_text(FormatTextOptions {
        path: Path::new(filename),
        extension: None,
        text: code.into(),
        config: &config,
        external_formatter: None,
        memory: &FormatMemory::new(),
    })
    .map_err(|error| FormatError::Syntax {
        detail: error.to_string(),
    })?;
    // None means the file asked to be ignored; leave it as written.
    Ok(formatted.unwrap_or_else(|| code.to_string()))
}

/// Which tool a project uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProjectTool {
    /// Prettier.
    Prettier,
    /// Biome.
    Biome,
}

/// A project's own formatter, found by [`project_formatter`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProjectFormatter {
    /// The tool.
    pub tool: ProjectTool,
    /// The tool's script in the project's `node_modules`.
    pub script: PathBuf,
}

/// The project's own formatter, when `folder` has its config (Prettier: `.prettierrc*`,
/// `prettier.config.*`, or a "prettier" key in `package.json`; Biome: `biome.json` or
/// `biome.jsonc`) and the tool in `folder/node_modules`.
pub fn project_formatter(folder: &Path) -> Option<ProjectFormatter> {
    let prettier = folder.join("node_modules/prettier/bin/prettier.cjs");
    if prettier.is_file() && has_prettier_config(folder) {
        return Some(ProjectFormatter {
            tool: ProjectTool::Prettier,
            script: prettier,
        });
    }
    let biome = folder.join("node_modules/@biomejs/biome/bin/biome");
    let has_config = ["biome.json", "biome.jsonc"]
        .iter()
        .any(|name| folder.join(name).is_file());
    (biome.is_file() && has_config).then_some(ProjectFormatter {
        tool: ProjectTool::Biome,
        script: biome,
    })
}

fn has_prettier_config(folder: &Path) -> bool {
    let named = std::fs::read_dir(folder)
        .into_iter()
        .flatten()
        .flatten()
        .any(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            name.starts_with(".prettierrc") || name.starts_with("prettier.config.")
        });
    named
        || std::fs::read_to_string(folder.join("package.json"))
            .ok()
            .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
            .is_some_and(|json| json.get("prettier").is_some())
}

/// Formats with the project's tool, run by `node` through stdin, as if the file were
/// `<folder>/<filename>`. Times out after 10 s.
pub fn format_with_project(
    tool: &ProjectFormatter,
    node: &Path,
    folder: &Path,
    code: &str,
    filename: &str,
) -> Result<String, FormatError> {
    let mut command = Command::new(node);
    command.arg(&tool.script).current_dir(folder);
    match tool.tool {
        ProjectTool::Prettier => command.arg("--stdin-filepath").arg(folder.join(filename)),
        ProjectTool::Biome => command
            .arg("format")
            .arg(format!("--stdin-file-path={filename}")),
    };
    command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut wrap = CommandWrap::from(command);
    #[cfg(unix)]
    wrap.wrap(process_wrap::std::ProcessGroup::leader());
    #[cfg(windows)]
    wrap.wrap(process_wrap::std::JobObject);
    wrap.wrap(KillOnDrop);
    let mut child = wrap.spawn().map_err(|error| FormatError::Spawn {
        detail: error.to_string(),
    })?;
    // Threads feed stdin and drain both pipes so a full pipe never blocks the tool.
    let input = code.as_bytes().to_vec();
    let mut stdin = child.stdin().take();
    thread::spawn(move || {
        if let Some(stdin) = stdin.as_mut() {
            let _ = stdin.write_all(&input);
        }
    });
    let stdout = drain(child.stdout().take());
    let stderr = drain(child.stderr().take());
    let deadline = Instant::now() + PROJECT_TIMEOUT;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(10)),
            Ok(None) => {
                let _ = child.start_kill();
                return Err(FormatError::Timeout);
            }
            Err(error) => {
                return Err(FormatError::Spawn {
                    detail: error.to_string(),
                });
            }
        }
    };
    let stdout = stdout.join().unwrap_or_default();
    if status.success() {
        Ok(stdout)
    } else {
        let stderr = stderr.join().unwrap_or_default();
        Err(FormatError::Tool {
            stderr: stderr.trim().to_string(),
        })
    }
}

fn drain(pipe: Option<impl Read + Send + 'static>) -> thread::JoinHandle<String> {
    thread::spawn(move || {
        let mut text = String::new();
        if let Some(mut pipe) = pipe {
            let _ = pipe.read_to_string(&mut text);
        }
        text
    })
}
