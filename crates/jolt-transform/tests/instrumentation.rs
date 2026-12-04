//! Tests for the instrumentation rules of T-004: top-level expressions (rule 1),
//! `//?` magic comments and logpoints (rule 2, ADR 0014) and console calls (rule 3).
//!
//! Why it exists: the generated `__jolt.v` and `__jolt.log` calls are a contract
//! with the harness, so each rule and each exception has a test here.
//! Talks to: the public `jolt_transform::transform` API only.

use jolt_transform::{Diagnostic, MAGIC_COMMENT, TransformOptions, TransformOutput, transform};

fn run(source: &str) -> TransformOutput {
    run_with(source, TransformOptions::default())
}

fn run_with(source: &str, options: TransformOptions) -> TransformOutput {
    transform(source, &options).unwrap_or_else(|e| panic!("{e}\n{source}"))
}

fn code(source: &str) -> String {
    run(source).code
}

#[test]
fn worked_example_from_the_task_card() {
    let source = "const n: number = 21;\nn * 2;\nconsole.log('n is', n);\nconst items = [1, 2, 3].map((x) => x * n); //?\n";
    let options = TransformOptions {
        filename: "scratch.ts".into(),
        ..Default::default()
    };
    let expected = "const n = 21;\n__jolt.v(2, 1, n * 2, false);\n__jolt.log(3, 1, \"log\", \"n is\", n);\nconst items = __jolt.v(4, 1, [\n\t1,\n\t2,\n\t3\n].map((x) => x * n), true);\n";
    assert_eq!(run_with(source, options).code, expected);
}

#[test]
fn top_level_expression_statements_are_wrapped() {
    assert_eq!(
        code("let a = 1;\na + 1;\na = 5;"),
        "let a = 1;\n__jolt.v(2, 1, a + 1, false);\n__jolt.v(3, 1, a = 5, false);\n"
    );
    // A sequence expression needs parentheses to stay one argument.
    assert!(code("1, 2;").contains("__jolt.v(1, 1, (1, 2), false)"));
}

#[test]
fn a_string_at_the_top_is_a_value_not_a_directive() {
    let out = code("'hello';\n\"use strict\"; //?\nx;");
    assert_eq!(
        out,
        "__jolt.v(1, 1, \"hello\", false);\n__jolt.v(2, 1, \"use strict\", true);\n__jolt.v(3, 1, x, false);\n"
    );
}

#[test]
fn nested_expression_statements_are_not_wrapped() {
    let out = code("function f() {\n  1 + 1;\n}\nif (true) {\n  2 + 2;\n}");
    assert!(!out.contains("__jolt"), "{out}");
}

#[test]
fn columns_are_utf16_and_one_based() {
    // `/* 😀 */ ` is 9 UTF-16 code units (the emoji is two), so `x` starts at column 10.
    assert!(code("/* 😀 */ x;").contains("__jolt.v(1, 10, x, false)"));
    assert!(code("\n\n    y;").contains("__jolt.v(3, 5, y, false)"));
}

#[test]
fn magic_comment_forms_that_match() {
    for source in ["x; //?", "x; // ?", "x; //?   ", "x;\t//\t?"] {
        assert!(code(source).contains("__jolt.v(1, 1, x, true)"), "{source}");
    }
    assert_eq!(MAGIC_COMMENT, "//?");
}

#[test]
fn magic_comment_forms_that_do_not_match() {
    for source in ["x; //??", "x; //? note", "x; /* ? */", "x; // ? ?"] {
        assert!(
            code(source).contains("__jolt.v(1, 1, x, false)"),
            "{source}"
        );
    }
    let out = code("function f() {\n  return 1; //??\n}");
    assert!(!out.contains("__jolt"), "{out}");
}

#[test]
fn a_marked_top_level_expression_is_wrapped_once() {
    assert_eq!(code("x; //?"), "__jolt.v(1, 1, x, true);\n");
}

#[test]
fn only_the_first_statement_on_a_marked_line_is_explicit() {
    let out = code("a; b; //?");
    assert!(
        out.contains("__jolt.v(1, 1, a, true)") && out.contains("__jolt.v(1, 4, b, false)"),
        "{out}"
    );
    // The declaration starts first, so the `return` inside the arrow is left alone.
    let out = code("const f = () => { return 1; }; //?");
    assert_eq!(out.matches("__jolt.v").count(), 1, "{out}");
}

#[test]
fn marked_lines_inside_loops_and_functions() {
    let source = "function f(a) {\n  for (let i = 0; i < 3; i++) {\n    i * a; //?\n  }\n  const b = a * 2; //?\n  return b + 1; //?\n}";
    let out = code(source);
    assert!(out.contains("__jolt.v(3, 5, i * a, true)"), "{out}");
    assert!(
        out.contains("const b = __jolt.v(5, 3, a * 2, true)"),
        "{out}"
    );
    assert!(out.contains("return __jolt.v(6, 3, b + 1, true)"), "{out}");
}

#[test]
fn marked_statement_inside_an_if_without_braces() {
    let out = code("function f(x) {\n  if (x) return x * 2; //?\n}");
    assert!(out.contains("return __jolt.v(2, 10, x * 2, true)"), "{out}");
}

#[test]
fn marked_declarations_wrap_every_initializer() {
    let out = code("const { a, b } = { a: 1, b: 2 }; //?");
    assert!(out.contains("const { a, b } = __jolt.v(1, 1, {"), "{out}");
    let out = code("let p = 1, q, r = 3; //?");
    assert!(
        out.contains("let p = __jolt.v(1, 1, 1, true), q, r = __jolt.v(1, 1, 3, true);"),
        "{out}"
    );
    let out = code("export const e = 1; //?");
    assert!(
        out.contains("export const e = __jolt.v(1, 8, 1, true);"),
        "{out}"
    );
}

#[test]
fn nothing_to_report_gives_a_warning() {
    let out = run("let z; //?\n//?\nfunction g() {\n  return; //?\n}\nfor (const k of []) {} //?");
    let lines: Vec<u32> = out.warnings.iter().map(|w| w.line).collect();
    assert_eq!(lines, [1, 2, 4, 6]);
    let first = Diagnostic {
        message: "nothing to report on line 1".into(),
        line: 1,
        column: 8,
    };
    assert_eq!(out.warnings[0], first);
    assert!(!out.code.contains("__jolt"), "{}", out.code);
}

#[test]
fn logpoints_mark_lines_like_the_magic_comment() {
    let options = TransformOptions {
        logpoints: vec![2, 3, 3, 9],
        ..Default::default()
    };
    let out = run_with(
        "function f(a) {\n  const b = a + 1;\n  return b;\n}",
        options,
    );
    assert!(
        out.code.contains("const b = __jolt.v(2, 3, a + 1, true)"),
        "{}",
        out.code
    );
    assert!(
        out.code.contains("return __jolt.v(3, 3, b, true)"),
        "{}",
        out.code
    );
    assert_eq!(
        out.warnings,
        [Diagnostic {
            message: "nothing to report on line 9".into(),
            line: 9,
            column: 1
        }]
    );
}

#[test]
fn console_calls_become_jolt_log_anywhere() {
    let out =
        code("function f(xs) {\n  console.info('xs', ...xs);\n  return console.log(1) || 2;\n}");
    assert!(
        out.contains("__jolt.log(2, 3, \"info\", \"xs\", ...xs);"),
        "{out}"
    );
    assert!(
        out.contains("return __jolt.log(3, 10, \"log\", 1) || 2;"),
        "{out}"
    );
}

#[test]
fn a_console_call_is_never_wrapped() {
    assert_eq!(code("console.log(1);"), "__jolt.log(1, 1, \"log\", 1);\n");
    // On a marked line the call already reports, so there is no warning either.
    let out = run("console.log(2); //?");
    assert_eq!(out.code, "__jolt.log(1, 1, \"log\", 2);\n");
    assert!(out.warnings.is_empty());
    assert_eq!(code("(console.log(3));"), "__jolt.log(1, 2, \"log\", 3);\n");
}

#[test]
fn shadowed_console_is_left_alone() {
    let out = code(
        "{\n  const console = { log: (x) => x };\n  console.log('local');\n}\nfunction g(console) {\n  console.warn(1);\n}",
    );
    assert!(!out.contains("__jolt.log"), "{out}");
}

#[test]
fn computed_optional_and_other_console_uses_are_left_alone() {
    for source in [
        "console['log'](1);",
        "console.log?.(1);",
        "console?.log(1);",
        "const c = console;",
    ] {
        let out = code(source);
        assert!(
            !out.contains("__jolt.log") && out.contains("console"),
            "{source}: {out}"
        );
    }
    // Not a console call, so rule 1 wraps it like any other expression.
    assert!(code("console.log?.(1);").contains("__jolt.v(1, 1, console.log?.(1), false)"));
}

#[test]
fn uninstrumented_code_is_only_stripped() {
    let options = TransformOptions {
        filename: "scratch.ts".into(),
        instrument: false,
        logpoints: vec![2],
        ..Default::default()
    };
    let out = run_with(
        "const n: number = 21;\nn * 2; //?\nconsole.log(n);\n",
        options,
    );
    assert_eq!(out.code, "const n = 21;\nn * 2;\nconsole.log(n);\n");
    assert!(out.warnings.is_empty());
}
