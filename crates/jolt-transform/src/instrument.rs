//! Rewrites the program so it reports its own results through `__jolt`.
//!
//! Why it exists: Jolt shows each line's value beside it. This module applies
//! the instrumentation rules of T-004 (top-level expressions, `//?` magic
//! comments and logpoints from ADR 0014, console calls). It runs before
//! TypeScript and JSX are removed, so every span still points at the user's code.
//! Talks to: Oxc's AST and semantic `Scoping` (to tell the global `console` from
//! a local one) and `position` for line numbers. The harness defines `__jolt`
//! with exactly two functions, `v(line, column, value, explicit)` and
//! `log(line, column, method, ...args)`.

use oxc::allocator::{Allocator, ArenaBox, ReplaceWith};
use oxc::ast::CommentKind;
use oxc::ast::ast::{
    Argument, CallExpression, Declaration, Expression, IdentifierName, Program, Statement,
};
use oxc::ast::builder::AstBuilder;
use oxc::ast_visit::{VisitJsMut, walk_js_mut};
use oxc::semantic::Scoping;
use oxc::span::{GetSpan, SPAN};
use oxc::str::Ident;

use crate::position::LineIndex;

/// A marked line: its first instrumentable statement reports with `explicit = true`.
struct Mark {
    line: u32,
    /// Where the `//?` starts (1 for a logpoint), for the "nothing to report" warning.
    column: u32,
    used: bool,
}

/// Instruments `program` in place. Returns the marked lines where nothing
/// instrumentable starts, as (line, column), so the caller can warn about them.
pub(crate) fn instrument<'a>(
    program: &mut Program<'a>,
    allocator: &'a Allocator,
    scoping: &Scoping,
    lines: &LineIndex,
    logpoints: &[u32],
) -> Vec<(u32, u32)> {
    let marks = find_marks(program, lines, logpoints);
    let mut instrumenter = Instrumenter {
        ast: AstBuilder::new(allocator),
        scoping,
        lines,
        marks,
        depth: 0,
    };
    // A string alone at the top parses as a directive (like 'use strict'), but in a
    // scratchpad it is a value to show, so it goes back into the body as `E;`.
    let ast = &instrumenter.ast;
    let strings = program.directives.drain(..).map(|d| {
        let value = Expression::StringLiteral(ArenaBox::new_in(d.expression, ast));
        Statement::new_expression_statement(d.span, value, ast)
    });
    program.body.splice(0..0, strings);
    instrumenter.visit_program(program);
    instrumenter
        .marks
        .iter()
        .filter(|m| !m.used)
        .map(|m| (m.line, m.column))
        .collect()
}

/// Lines that end in a line comment whose text, trimmed, is exactly `?`, plus
/// logpoint lines; sorted by line, one entry per line.
fn find_marks(program: &Program, lines: &LineIndex, logpoints: &[u32]) -> Vec<Mark> {
    let mut marks: Vec<Mark> = program
        .comments
        .iter()
        .filter(|c| c.kind == CommentKind::Line)
        .filter(|c| c.content_span().source_text(program.source_text).trim() == "?")
        .map(|c| {
            let (line, column) = lines.line_col(c.span.start);
            Mark {
                line,
                column,
                used: false,
            }
        })
        .collect();
    for &line in logpoints {
        if !marks.iter().any(|m| m.line == line) {
            marks.push(Mark {
                line,
                column: 1,
                used: false,
            });
        }
    }
    marks.sort_by_key(|m| m.line);
    marks
}

struct Instrumenter<'a, 'b> {
    ast: AstBuilder<'a>,
    scoping: &'b Scoping,
    lines: &'b LineIndex<'b>,
    marks: Vec<Mark>,
    /// 0 while visiting statements directly in the program body.
    depth: u32,
}

impl<'a> Instrumenter<'a, '_> {
    /// Uses up the mark on `line`, if there is one left. Called only for
    /// instrumentable statements, so the first one on the line wins.
    fn claim(&mut self, line: u32) -> bool {
        match self.marks.binary_search_by_key(&line, |m| m.line) {
            Ok(i) if !self.marks[i].used => {
                self.marks[i].used = true;
                true
            }
            _ => false,
        }
    }

    /// Replaces `expr` with `__jolt.v(line, column, expr, explicit)`, where line
    /// and column are those of byte offset `start` (the statement's start).
    fn wrap(&self, expr: &mut Expression<'a>, start: u32, explicit: bool) {
        let (line, column) = self.lines.line_col(start);
        // The call keeps the expression's span so its code maps back to that line.
        let span = expr.span();
        expr.replace_with(|value| {
            let args = [
                self.number(line),
                self.number(column),
                Argument::from(value),
                Argument::from(Expression::new_boolean_literal(SPAN, explicit, &self.ast)),
            ];
            Expression::new_call_expression(span, self.jolt("v"), None, args, false, &self.ast)
        });
    }

    /// The method name when `call` is `console.<name>(…)` on the global
    /// `console`. Optional calls and `console?.x()` do not count.
    fn console_method(&self, call: &CallExpression<'a>) -> Option<Ident<'a>> {
        let Expression::StaticMemberExpression(member) = &call.callee else {
            return None;
        };
        let Expression::Identifier(object) = &member.object else {
            return None;
        };
        let global = object
            .reference_id
            .get()
            .is_some_and(|reference| self.scoping.get_reference(reference).symbol_id().is_none());
        let plain = !call.optional && !member.optional;
        (plain && object.name == "console" && global).then_some(member.property.name)
    }

    fn is_console_call(&self, expr: &Expression<'a>) -> bool {
        matches!(expr.without_parentheses(), Expression::CallExpression(call)
            if self.console_method(call).is_some())
    }

    /// `__jolt.<name>`
    fn jolt(&self, name: &'static str) -> Expression<'a> {
        let object = Expression::new_identifier(SPAN, "__jolt", &self.ast);
        let property = IdentifierName::new(SPAN, name, &self.ast);
        Expression::new_static_member_expression(SPAN, object, property, false, &self.ast)
    }

    fn number(&self, n: u32) -> Argument<'a> {
        Argument::from(Expression::new_numeric_literal(
            SPAN,
            f64::from(n),
            None,
            &self.ast,
        ))
    }
}

impl<'a> VisitJsMut<'a> for Instrumenter<'a, '_> {
    fn visit_statement(&mut self, stmt: &mut Statement<'a>) {
        let start = stmt.span().start;
        let line = self.lines.line(start);
        match stmt {
            // The console call reports itself (see visit_call_expression), so
            // it is never wrapped; it still counts as reporting a marked line.
            Statement::ExpressionStatement(s) if self.is_console_call(&s.expression) => {
                self.claim(line);
            }
            Statement::ExpressionStatement(s) => {
                let explicit = self.claim(line);
                if explicit || self.depth == 0 {
                    self.wrap(&mut s.expression, start, explicit);
                }
            }
            Statement::ReturnStatement(s) => {
                if let Some(value) = &mut s.argument
                    && self.claim(line)
                {
                    self.wrap(value, start, true);
                }
            }
            _ => {}
        }
        self.depth += 1;
        walk_js_mut::walk_statement(self, stmt);
        self.depth -= 1;
    }

    // Variable declarations arrive here both as statements and inside
    // `export const …`, but not from `for (let …)` heads, which have no value to show.
    fn visit_declaration(&mut self, decl: &mut Declaration<'a>) {
        if let Declaration::VariableDeclaration(var) = decl
            && !var.declare
            && var
                .declarations
                .iter()
                .any(|declarator| declarator.init.is_some())
            && self.claim(self.lines.line(var.span.start))
        {
            let start = var.span.start;
            for init in var.declarations.iter_mut().filter_map(|d| d.init.as_mut()) {
                self.wrap(init, start, true);
            }
        }
        walk_js_mut::walk_declaration(self, decl);
    }

    fn visit_call_expression(&mut self, call: &mut CallExpression<'a>) {
        if let Some(method) = self.console_method(call) {
            let (line, column) = self.lines.line_col(call.span.start);
            let name = Expression::new_string_literal(SPAN, method, None, &self.ast);
            let leading = [self.number(line), self.number(column), Argument::from(name)];
            call.arguments.splice(0..0, leading);
            call.callee = self.jolt("log");
        }
        walk_js_mut::walk_call_expression(self, call);
    }
}
