//! Points the user's free `require`, `__filename` and `__dirname` at the harness's globals.
//!
//! Why it exists: the harness defines these three names on `globalThis`, aimed
//! at the user's folder, so CommonJS habits work in the ES module Jolt runs.
//! Bun gives every ES module its own versions instead, aimed at the run module
//! in Jolt's temporary folder, which would hide the harness's (ADR 0013).
//! Writing `globalThis.require` reaches the harness's version on every runtime.
//! Talks to: Oxc's AST and the first semantic pass's `Scoping`, to leave names
//! the user declared alone. Runs after `imports`, which looks for `require(…)` calls.

use oxc::allocator::Allocator;
use oxc::ast::ast::{Expression, IdentifierName, IdentifierReference, ObjectProperty, Program};
use oxc::ast::builder::AstBuilder;
use oxc::ast_visit::{VisitJsMut, walk_js_mut};
use oxc::semantic::Scoping;
use oxc::span::SPAN;

/// The CommonJS names the harness provides.
const NAMES: [&str; 3] = ["require", "__filename", "__dirname"];

/// Rewrites every free use of [`NAMES`] in `program` to `globalThis.<name>`.
pub(crate) fn rewrite<'a>(program: &mut Program<'a>, allocator: &'a Allocator, scoping: &Scoping) {
    Globals {
        ast: AstBuilder::new(allocator),
        scoping,
    }
    .visit_program(program);
}

struct Globals<'a, 'b> {
    ast: AstBuilder<'a>,
    scoping: &'b Scoping,
}

impl Globals<'_, '_> {
    /// True for one of [`NAMES`] that the user's code does not declare. Nodes
    /// added by instrumentation have no reference and are never free names.
    fn is_free(&self, id: &IdentifierReference) -> bool {
        NAMES.contains(&id.name.as_str())
            && id
                .reference_id
                .get()
                .is_some_and(|r| self.scoping.get_reference(r).symbol_id().is_none())
    }
}

impl<'a> VisitJsMut<'a> for Globals<'a, '_> {
    fn visit_expression(&mut self, expr: &mut Expression<'a>) {
        if let Expression::Identifier(id) = expr
            && self.is_free(id)
        {
            let object = Expression::new_identifier(SPAN, "globalThis", &self.ast);
            let property = IdentifierName::new(SPAN, id.name, &self.ast);
            *expr = Expression::new_static_member_expression(
                id.span, object, property, false, &self.ast,
            );
            return;
        }
        walk_js_mut::walk_expression(self, expr);
    }

    // `{ require }` must become `{ require: globalThis.require }`, not `{ globalThis.require }`.
    fn visit_object_property(&mut self, property: &mut ObjectProperty<'a>) {
        if property.shorthand
            && let Expression::Identifier(id) = &property.value
            && self.is_free(id)
        {
            property.shorthand = false;
        }
        walk_js_mut::walk_object_property(self, property);
    }
}

#[cfg(test)]
mod tests {
    use crate::{TransformOptions, transform};

    fn code(source: &str) -> String {
        transform(source, &TransformOptions::default())
            .unwrap()
            .code
    }

    #[test]
    fn free_names_point_at_globals() {
        let out = code(
            "const fs = require('node:fs');\nconst here = { __filename, dir: __dirname };\ntypeof require.resolve;\n",
        );
        assert!(out.contains("globalThis.require(\"node:fs\")"), "{out}");
        assert!(out.contains("__filename: globalThis.__filename"), "{out}");
        assert!(out.contains("dir: globalThis.__dirname"), "{out}");
        assert!(out.contains("typeof globalThis.require.resolve"), "{out}");
    }

    #[test]
    fn declared_names_are_left_alone() {
        let out = code(
            "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);\nrequire('x');\nfunction f(__dirname: string) { return __dirname; }\n",
        );
        assert!(!out.contains("globalThis"), "{out}");
    }

    #[test]
    fn require_calls_are_still_listed_as_imports() {
        let output = transform("require('lodash');\n", &TransformOptions::default()).unwrap();
        assert_eq!(output.imports.len(), 1);
        assert!(
            output.code.contains("globalThis.require(\"lodash\")"),
            "{}",
            output.code
        );
    }
}
