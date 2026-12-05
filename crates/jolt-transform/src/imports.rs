//! Lists the modules a snippet imports and points relative imports at real files.
//!
//! Why it exists: the supervisor must know which packages a snippet needs, and
//! relative imports must resolve against the user's folder rather than the
//! temporary file Jolt runs (rules 7 and 8 of T-004).
//! Talks to: Oxc's AST and semantic `Scoping` (to tell the global `require` from
//! a local one), `position` for line numbers and `file_url` for the rewrite.

use std::path::Path;

use oxc::allocator::Allocator;
use oxc::ast::ast::{
    Argument, CallExpression, ExportAllDeclaration, ExportFromDeclaration, Expression,
    ImportDeclaration, ImportExpression, Program, StringLiteral,
};
use oxc::ast::builder::AstBuilder;
use oxc::ast_visit::{VisitJsMut, walk_js_mut};
use oxc::semantic::Scoping;
use oxc::str::JSStr;

use crate::file_url::{file_url, is_windows_path, resolve};
use crate::position::LineIndex;
use crate::{ImportKind, ImportRef};

/// Node's built-in modules that work without the `node:` prefix, from
/// `node -p "require('module').builtinModules"` on Node v26.9.0. The prefixed-only
/// ones (`node:test`, `node:sqlite`, ...) are covered by the `node:` rule.
#[rustfmt::skip] // One name per line would make this list 60 lines long.
const NODE_BUILTINS: &[&str] = &[
    "_http_agent", "_http_client", "_http_common", "_http_incoming", "_http_outgoing",
    "_http_server", "_tls_common", "_tls_wrap", "assert", "assert/strict", "async_hooks",
    "buffer", "child_process", "cluster", "console", "constants", "crypto", "dgram",
    "diagnostics_channel", "dns", "dns/promises", "domain", "events", "fs", "fs/promises",
    "http", "http2", "https", "inspector", "inspector/promises", "module", "net", "os", "path",
    "path/posix", "path/win32", "perf_hooks", "process", "punycode", "querystring", "readline",
    "readline/promises", "repl", "stream", "stream/consumers", "stream/promises", "stream/web",
    "string_decoder", "sys", "timers", "timers/promises", "tls", "trace_events", "tty", "url",
    "util", "util/types", "v8", "vm", "wasi", "worker_threads", "zlib",
];

/// Records every import in `program`, in source order, and rewrites relative
/// specifiers against `base_dir` when it is set.
pub(crate) fn collect<'a>(
    program: &mut Program<'a>,
    allocator: &'a Allocator,
    scoping: &Scoping,
    lines: &LineIndex,
    base_dir: Option<&Path>,
) -> Vec<ImportRef> {
    let mut collector = Collector {
        ast: AstBuilder::new(allocator),
        scoping,
        lines,
        base_dir,
        imports: Vec::new(),
    };
    collector.visit_program(program);
    collector.imports
}

/// Sorts a specifier into the kinds the supervisor treats differently.
pub(crate) fn classify(spec: &str) -> ImportKind {
    let starts_with_any = |prefixes: &[&str]| prefixes.iter().any(|p| spec.starts_with(p));
    // `bun` alone is Bun's own module (`import { sleep } from "bun"`), not an npm package.
    if starts_with_any(&["node:", "bun:"]) || spec == "bun" || NODE_BUILTINS.contains(&spec) {
        ImportKind::Builtin
    } else if starts_with_any(&["./", "../", "/", "file:"])
        || spec == "."
        || spec == ".."
        || is_windows_path(spec)
    {
        ImportKind::Relative
    } else if starts_with_any(&["http:", "https:", "data:", "jsr:"]) {
        ImportKind::Url
    } else {
        ImportKind::Package {
            name: package_name(spec.strip_prefix("npm:").unwrap_or(spec)),
        }
    }
}

/// `lodash/fp` → `lodash`, `@scope/pkg/sub` → `@scope/pkg`, `chalk@5` → `chalk`.
fn package_name(bare: &str) -> String {
    let segments = if bare.starts_with('@') { 2 } else { 1 };
    let end = bare
        .match_indices('/')
        .nth(segments - 1)
        .map_or(bare.len(), |(i, _)| i);
    let name = &bare[..end];
    // The first `@` after the start begins a version; a leading `@` is the scope.
    match name.char_indices().skip(1).find(|&(_, c)| c == '@') {
        Some((at, _)) => name[..at].to_string(),
        None => name.to_string(),
    }
}

struct Collector<'a, 'b> {
    ast: AstBuilder<'a>,
    scoping: &'b Scoping,
    lines: &'b LineIndex<'b>,
    base_dir: Option<&'b Path>,
    imports: Vec<ImportRef>,
}

impl<'a> Collector<'a, '_> {
    /// Adds `literal` to the list and, for `./`, `../`, `.` and `..`, rewrites it in place:
    /// to a filesystem path for `require`, to a `file://` URL for ES imports.
    fn record(&mut self, literal: &mut StringLiteral<'a>, is_require: bool) {
        // A specifier with lone surrogates cannot name a file; leave it alone.
        let Some(spec) = literal.value.as_str() else {
            return;
        };
        self.imports.push(ImportRef {
            specifier: spec.to_string(),
            kind: classify(spec),
            line: self.lines.line(literal.span.start),
        });
        let Some(base_dir) = self.base_dir else {
            return;
        };
        let relative = spec.starts_with("./") || spec.starts_with("../");
        if !(relative || spec == "." || spec == "..") {
            return;
        }
        let rewritten = if is_require {
            resolve(base_dir, spec)
        } else {
            // A `?query` or `#hash` is part of the URL, not the file name.
            let (path, suffix) = spec.split_at(spec.find(['?', '#']).unwrap_or(spec.len()));
            file_url(&resolve(base_dir, path)) + suffix
        };
        literal.value = JSStr::from_str_in(&rewritten, &self.ast);
        literal.raw = None;
    }

    /// True when `callee` is the global `require`, not a local variable.
    fn is_global_require(&self, callee: &Expression<'a>) -> bool {
        let Expression::Identifier(id) = callee else {
            return false;
        };
        let global = id
            .reference_id
            .get()
            .is_some_and(|reference| self.scoping.get_reference(reference).symbol_id().is_none());
        id.name == "require" && global
    }
}

impl<'a> VisitJsMut<'a> for Collector<'a, '_> {
    fn visit_import_declaration(&mut self, it: &mut ImportDeclaration<'a>) {
        if !it.import_kind.is_type() {
            self.record(&mut it.source, false);
        }
    }

    fn visit_export_all_declaration(&mut self, it: &mut ExportAllDeclaration<'a>) {
        if !it.export_kind.is_type() {
            self.record(&mut it.source, false);
        }
    }

    fn visit_export_from_declaration(&mut self, it: &mut ExportFromDeclaration<'a>) {
        if !it.export_kind.is_type() {
            self.record(&mut it.source, false);
        }
    }

    fn visit_import_expression(&mut self, it: &mut ImportExpression<'a>) {
        if let Expression::StringLiteral(literal) = &mut it.source {
            self.record(literal, false);
        }
        walk_js_mut::walk_import_expression(self, it);
    }

    fn visit_call_expression(&mut self, it: &mut CallExpression<'a>) {
        if self.is_global_require(&it.callee)
            && let Some(Argument::StringLiteral(literal)) = it.arguments.first_mut()
        {
            self.record(literal, true);
        }
        walk_js_mut::walk_call_expression(self, it);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn package(name: &str) -> ImportKind {
        ImportKind::Package {
            name: name.to_string(),
        }
    }

    #[test]
    fn classifies_builtins() {
        for spec in [
            "node:fs",
            "bun:sqlite",
            "bun",
            "fs",
            "fs/promises",
            "node:test",
            "path",
        ] {
            assert_eq!(classify(spec), ImportKind::Builtin, "{spec}");
        }
    }

    #[test]
    fn classifies_relative_and_absolute_paths() {
        for spec in [
            "./a",
            "../a",
            "/abs/a.js",
            "file:///a.js",
            ".",
            "..",
            r"C:\a.js",
            "C:/a",
        ] {
            assert_eq!(classify(spec), ImportKind::Relative, "{spec}");
        }
    }

    #[test]
    fn classifies_urls() {
        for spec in [
            "https://esm.sh/x",
            "http://x",
            "data:text/javascript,1",
            "jsr:@std/path",
        ] {
            assert_eq!(classify(spec), ImportKind::Url, "{spec}");
        }
    }

    #[test]
    fn extracts_package_names() {
        assert_eq!(classify("lodash"), package("lodash"));
        assert_eq!(classify("lodash/fp"), package("lodash"));
        assert_eq!(classify("@scope/pkg"), package("@scope/pkg"));
        assert_eq!(classify("@scope/pkg/sub/deep"), package("@scope/pkg"));
        assert_eq!(classify("npm:chalk@5"), package("chalk"));
        assert_eq!(classify("npm:@scope/pkg@1.2.3/sub"), package("@scope/pkg"));
        assert_eq!(classify("fsevents"), package("fsevents"));
        assert_eq!(classify(""), package(""));
        assert_eq!(classify("npm:"), package(""));
    }
}
