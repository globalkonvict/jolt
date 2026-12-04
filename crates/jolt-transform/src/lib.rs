//! Turns the code a user typed into an ES module that reports its own results.
//!
//! Why it exists: parsing, type stripping and instrumentation are the hot path
//! between a keystroke and a result, so they run in Rust (BUILD_BRIEF section 6.2).
//! [`transform`] parses with Oxc (ADR 0003), instruments the user's code, then
//! lets Oxc remove TypeScript and JSX and print the module with a source map.
//! Talks to: nothing at run time; `jolt-core` and the app call into it. The
//! generated code calls the harness's global `__jolt` (see `instrument`).
#![deny(missing_docs)]

mod file_url;
mod globals;
mod imports;
mod instrument;
mod position;

use std::fmt;
use std::path::{Path, PathBuf};

use oxc::allocator::Allocator;
use oxc::ast::ast::Program;
use oxc::codegen::{Codegen, CodegenOptions};
use oxc::diagnostics::Diagnostics;
use oxc::parser::Parser;
use oxc::semantic::SemanticBuilder;
use oxc::span::SourceType;
use oxc::transformer::Transformer;

use position::{LineIndex, Mapping};

/// The magic comment that makes a line report its value (ADR 0014).
pub const MAGIC_COMMENT: &str = "//?";

/// What to transform and how.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TransformOptions {
    /// File name for diagnostics and the source map, e.g. "scratch.tsx". Its extension
    /// picks the dialect (.js .mjs .cjs .jsx .ts .mts .cts .tsx); any other extension
    /// or none is treated as TSX, so TypeScript and JSX work with no configuration.
    pub filename: String,
    /// Directory that relative import specifiers resolve against. None leaves them
    /// unchanged. It should be an absolute path.
    pub base_dir: Option<PathBuf>,
    /// Extra 1-based lines to report, from logpoints set in the editor gutter.
    pub logpoints: Vec<u32>,
    /// Whether to add the reporting calls. False only strips types and resolves
    /// imports, so a benchmark times the code and not Jolt (ADR 0025).
    pub instrument: bool,
}

impl Default for TransformOptions {
    fn default() -> Self {
        TransformOptions {
            filename: "scratch.tsx".to_string(),
            base_dir: None,
            logpoints: Vec::new(),
            instrument: true,
        }
    }
}

/// The result of a successful [`transform`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TransformOutput {
    /// The instrumented ES module.
    pub code: String,
    /// Source map JSON (v3) from the generated code back to the original.
    pub source_map: String,
    /// Every module the code imports, in source order.
    pub imports: Vec<ImportRef>,
    /// Problems that do not stop the code from running, such as a `//?` line
    /// with nothing to report.
    pub warnings: Vec<Diagnostic>,
    mappings: Vec<Mapping>,
}

impl TransformOutput {
    /// Maps a 1-based (line, column) in `code` to the 1-based original position.
    /// Columns count UTF-16 code units, like editors and stack traces.
    pub fn original_position(&self, line: u32, column: u32) -> Option<Position> {
        let (line, column) =
            position::lookup(&self.mappings, line.checked_sub(1)?, column.checked_sub(1)?)?;
        Some(Position {
            line: line + 1,
            column: column + 1,
        })
    }
}

/// A place in source code. Both numbers are 1-based; the column counts UTF-16 code units.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Position {
    /// Line, from 1.
    pub line: u32,
    /// Column in UTF-16 code units, from 1.
    pub column: u32,
}

/// One module specifier found in the code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImportRef {
    /// The specifier exactly as written, before any rewriting.
    pub specifier: String,
    /// What kind of module it names.
    pub kind: ImportKind,
    /// The 1-based line of the specifier in the original code.
    pub line: u32,
}

/// What kind of module a specifier names.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImportKind {
    /// A runtime built-in: `node:*`, `bun:*` or a Node built-in name such as `fs`.
    Builtin,
    /// A file: `./`, `../`, `/`, `file:` or a Windows absolute path.
    Relative,
    /// A URL: `http:`, `https:`, `data:` or `jsr:`.
    Url,
    /// A package from a registry.
    Package {
        /// The package name, such as `lodash` for `lodash/fp` or `chalk` for `npm:chalk@5`.
        name: String,
    },
}

/// A message about a place in the original code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    /// What is wrong.
    pub message: String,
    /// Line, from 1.
    pub line: u32,
    /// Column in UTF-16 code units, from 1.
    pub column: u32,
}

/// Why [`transform`] could not produce code.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TransformError {
    /// The code is not valid JavaScript or TypeScript.
    Syntax(Vec<Diagnostic>),
}

impl fmt::Display for TransformError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let TransformError::Syntax(diagnostics) = self;
        match diagnostics.first() {
            Some(first) => write!(
                f,
                "syntax error at line {}, column {}: {}. Fix the code at that line to run it again",
                first.line, first.column, first.message
            )?,
            None => write!(f, "syntax error. Fix the code to run it again")?,
        }
        match diagnostics.len() {
            0 | 1 => Ok(()),
            n => write!(f, " (and {} more)", n - 1),
        }
    }
}

impl std::error::Error for TransformError {}

/// The warning for a marked line where no statement starts.
fn nothing_to_report(line: u32, column: u32) -> Diagnostic {
    Diagnostic {
        message: format!("nothing to report on line {line}"),
        line,
        column,
    }
}

/// Stack for the transform thread. Oxc walks the syntax tree recursively, so
/// deeply nested code (tens of thousands of levels) would overflow an ordinary
/// thread's stack and abort the whole process, the app included. The memory is
/// reserved, not used: only as much as the nesting needs is ever touched.
// shortcut: input nested beyond about 100,000 levels, or one expression with more than
// about 200,000 operators, still overflows this stack (measured on a debug build);
// add a nesting limit to the parse step if real code ever gets close.
const STACK_BYTES: usize = 512 * 1024 * 1024;

/// Parses `source`, instruments it, removes TypeScript and JSX, and prints an ES
/// module with a source map. Never panics on any input.
pub fn transform(
    source: &str,
    options: &TransformOptions,
) -> Result<TransformOutput, TransformError> {
    std::thread::scope(|scope| {
        let worker = std::thread::Builder::new()
            .name("jolt-transform".into())
            .stack_size(STACK_BYTES)
            .spawn_scoped(scope, || transform_here(source, options));
        match worker {
            Ok(handle) => handle.join().unwrap_or_else(|_| Err(internal_error())),
            // No thread could be created (the system is out of resources): try in place.
            Err(_) => transform_here(source, options),
        }
    })
}

/// The error for a bug inside the transform, so a panic never reaches the caller.
fn internal_error() -> TransformError {
    TransformError::Syntax(vec![Diagnostic {
        message: "Jolt could not process this code because of an internal error; please report it with the code".into(),
        line: 1,
        column: 1,
    }])
}

fn transform_here(
    source: &str,
    options: &TransformOptions,
) -> Result<TransformOutput, TransformError> {
    let allocator = Allocator::default();
    let lines = LineIndex::new(source);
    let parsed = Parser::new(&allocator, source, source_type(&options.filename)).parse();
    check(&parsed.diagnostics, &lines)?;
    let mut program = parsed.program;

    // The first pass checks the rest of the syntax and tells instrumentation
    // which `console` and `require` are globals.
    let semantic = SemanticBuilder::new_compiler().build(&program);
    check(&semantic.diagnostics, &lines)?;
    let scoping = semantic.semantic.into_scoping();
    let unreported = if options.instrument {
        instrument::instrument(
            &mut program,
            &allocator,
            &scoping,
            &lines,
            &options.logpoints,
        )
    } else {
        Vec::new()
    };
    let imports = imports::collect(
        &mut program,
        &allocator,
        &scoping,
        &lines,
        options.base_dir.as_deref(),
    );
    globals::rewrite(&mut program, &allocator, &scoping);

    // Instrumentation added nodes, so the transformer needs fresh scopes.
    let scoping = SemanticBuilder::new()
        .with_excess_capacity(2.0)
        .with_enum_eval(true)
        .build(&program)
        .semantic
        .into_scoping();
    let path = Path::new(&options.filename);
    // The defaults strip TypeScript, compile JSX for the automatic runtime in
    // production mode, and leave modern syntax as written.
    let oxc_options = oxc::transformer::TransformOptions::default();
    let transformed =
        Transformer::new(&allocator, path, &oxc_options).build_with_scoping(scoping, &mut program);
    check(&transformed.diagnostics, &lines)?;

    let (code, source_map, mappings) = print(&program, path);
    let warnings = unreported
        .into_iter()
        .map(|(line, column)| nothing_to_report(line, column));
    Ok(TransformOutput {
        code,
        source_map,
        imports,
        warnings: warnings.collect(),
        mappings,
    })
}

/// Prints `program` as JavaScript with a source map, keeping the map's segments
/// for [`TransformOutput::original_position`].
fn print(program: &Program, path: &Path) -> (String, String, Vec<Mapping>) {
    let options = CodegenOptions {
        source_map_path: Some(path.to_path_buf()),
        ..CodegenOptions::default()
    };
    let printed = Codegen::new().with_options(options).build(program);
    let Some(map) = printed.map else {
        return (printed.code, String::new(), Vec::new());
    };
    let mappings = map
        .get_tokens()
        .filter(|t| t.get_source_id().is_some())
        .map(|t| Mapping {
            generated: (t.get_dst_line(), t.get_dst_col()),
            original: (t.get_src_line(), t.get_src_col()),
        })
        .collect();
    (printed.code, map.to_json_string(), mappings)
}

/// Picks the parser dialect from the file extension; anything unknown is TSX.
/// Everything parses as an ES module, because that is what runs.
fn source_type(filename: &str) -> SourceType {
    let extension = Path::new(filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("");
    SourceType::from_extension(extension)
        .unwrap_or(SourceType::tsx())
        .with_module(true)
}

/// Turns Oxc errors into a [`TransformError`] with original 1-based positions.
fn check(diagnostics: &Diagnostics, lines: &LineIndex) -> Result<(), TransformError> {
    let errors: Vec<Diagnostic> = diagnostics
        .errors()
        .map(|error| {
            let label = error
                .labels
                .iter()
                .find(|l| l.primary())
                .or(error.labels.first());
            let offset = label.map_or(0, |label| label.offset());
            let (line, column) = lines.line_col(offset);
            Diagnostic {
                message: error.message.to_string(),
                line,
                column,
            }
        })
        .collect();
    if errors.is_empty() {
        Ok(())
    } else {
        Err(TransformError::Syntax(errors))
    }
}
