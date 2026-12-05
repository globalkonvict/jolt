//! Tests for the rest of the transform contract in T-004: TypeScript and JSX
//! removal (rules 4–6), relative specifiers and the imports list (rules 7–8),
//! errors (rule 9) and source maps (rule 10).
//!
//! Why it exists: the harness and supervisor run this output, so what Oxc does
//! with its default options is pinned down here; an Oxc upgrade that changes it fails.
//! Talks to: the public `jolt_transform` API only.

use std::path::PathBuf;

use jolt_transform::{
    Diagnostic, ImportKind, ImportRef, Position, TransformError, TransformOptions, TransformOutput,
    transform,
};

fn run_as(filename: &str, source: &str) -> TransformOutput {
    let options = TransformOptions {
        filename: filename.into(),
        ..Default::default()
    };
    transform(source, &options).unwrap_or_else(|e| panic!("{e}\n{source}"))
}

fn with_base(base: &str, source: &str) -> TransformOutput {
    let options = TransformOptions {
        base_dir: Some(PathBuf::from(base)),
        ..Default::default()
    };
    transform(source, &options).unwrap_or_else(|e| panic!("{e}\n{source}"))
}

#[test]
fn typescript_is_removed() {
    let source = "interface A { x: number }\ntype B = string;\ndeclare const d: number;\nfunction f(a: number): number;\nfunction f(a: any) { return a; }\nconst v = (1 as number) satisfies number;\nlet w: string | undefined;\nw!;\n";
    let out = run_as("a.ts", source).code;
    assert_eq!(
        out,
        "function f(a) {\n\treturn a;\n}\nconst v = 1;\nlet w;\n__jolt.v(8, 1, w, false);\n"
    );
}

#[test]
fn enums_namespaces_and_parameter_properties_become_javascript() {
    let source = "enum E { A, B }\nnamespace N { export const x = 1; }\nclass P { constructor(public name: string) {} }\n";
    let out = run_as("a.ts", source).code;
    assert!(out.contains("E[E[\"A\"] = 0] = \"A\""), "{out}");
    assert!(
        out.contains("let N;") && out.contains("(N || (N = {}))"),
        "{out}"
    );
    assert!(out.contains("this.name = name;"), "{out}");
}

#[test]
fn jsx_uses_the_automatic_production_runtime() {
    let out = run_as("a.tsx", "const el = <div id=\"x\">{1}</div>;").code;
    assert!(
        out.starts_with("import { jsx as _jsx } from \"react/jsx-runtime\";"),
        "{out}"
    );
    assert!(
        out.contains("_jsx(\"div\", {") && !out.contains("jsxDEV"),
        "{out}"
    );
}

#[test]
fn modern_syntax_is_not_down_levelled() {
    let source = "class C { #p = 1; static { } m() { return this.#p ?? 0; } }\nconst o = { ...{ a: 1 } };\no?.a;\nlet q; q ??= 2 ** 3;\nawait Promise.resolve(1);\nusing r = { [Symbol.dispose]() {} };\ntry { } catch { }\n";
    let out = run_as("a.js", source).code;
    for kept in [
        "#p = 1",
        "static {",
        "?? 0",
        "...{ a: 1 }",
        "o?.a",
        "??= 2 ** 3",
        "await Promise",
        "using r",
        "catch {",
    ] {
        assert!(out.contains(kept), "missing {kept:?} in\n{out}");
    }
}

#[test]
fn the_extension_picks_the_dialect() {
    assert!(transform("const a: number = 1;", &opts("a.js")).is_err());
    assert!(transform("const el = <div />;", &opts("a.ts")).is_err());
    assert!(transform("const el = <div />;", &opts("a.jsx")).is_ok());
    // Unknown or missing extensions get TypeScript and JSX.
    assert!(transform("const el: unknown = <div />;", &opts("notes.txt")).is_ok());
    assert!(transform("const el: unknown = <div />;", &opts("scratch")).is_ok());
    // Every dialect is an ES module, because that is what runs.
    assert!(transform("import a from 'a';\nawait a;", &opts("a.cjs")).is_ok());
}

fn opts(filename: &str) -> TransformOptions {
    TransformOptions {
        filename: filename.into(),
        ..Default::default()
    }
}

#[test]
fn relative_specifiers_resolve_against_base_dir() {
    let source = "import a from './a.js';\nexport * from '../b.js';\nexport { c } from './c.js';\nimport './d.js';\nawait import('./e.js');\nconst f = require('./f.cjs');\nimport g from 'lodash';\nimport h from '/abs.js';\nconsole.log(a, c, g, h, f);";
    let out = with_base("/work/proj", source).code;
    for rewritten in [
        "from \"file:///work/proj/a.js\"",
        "from \"file:///work/b.js\"",
        "from \"file:///work/proj/c.js\"",
        "import \"file:///work/proj/d.js\"",
        "import(\"file:///work/proj/e.js\")",
        "require(\"/work/proj/f.cjs\")",
        "from \"lodash\"",
        "from \"/abs.js\"",
    ] {
        assert!(out.contains(rewritten), "missing {rewritten:?} in\n{out}");
    }
}

#[test]
fn the_folder_itself_resolves_against_base_dir() {
    let out = with_base(
        "/work/proj",
        "const here = require('.');\nimport up from '..';\nup;",
    )
    .code;
    assert!(out.contains("require(\"/work/proj\")"), "{out}");
    assert!(out.contains("from \"file:///work\""), "{out}");
}

#[test]
fn relative_specifiers_resolve_on_windows_drive_paths() {
    let out = with_base(
        r"C:\Users\Ana\proj",
        "import a from '../a.js';\nrequire('./b.js');\na;",
    )
    .code;
    assert!(out.contains("from \"file:///C:/Users/Ana/a.js\""), "{out}");
    assert!(
        out.contains(r#"require("C:\\Users\\Ana\\proj\\b.js")"#),
        "{out}"
    );
}

#[test]
fn specifiers_stay_unchanged_without_base_dir_or_for_local_require() {
    let out = run_as(
        "a.ts",
        "import a from './a.js';\nconst x = await import(`./t.js`);\na;",
    )
    .code;
    assert!(
        out.contains("from \"./a.js\"") && out.contains("import(`./t.js`)"),
        "{out}"
    );
    let out = with_base(
        "/p",
        "function f(require) {\n  return require('./x.js');\n}",
    )
    .code;
    assert!(out.contains("require(\"./x.js\")"), "{out}");
}

#[test]
fn imports_are_listed_with_kind_and_line() {
    let source = "import fs from 'node:fs';\nimport type { T } from './types';\nexport type { U } from './u';\nimport { pick } from 'lodash/fp';\nexport * from './all.js';\nconst m = await import('https://esm.sh/x');\nconst r = require('npm:chalk@5');\nconsole.log(fs, pick, m, r);";
    let out = run_as("a.ts", source);
    let import = |specifier: &str, kind: ImportKind, line| ImportRef {
        specifier: specifier.into(),
        kind,
        line,
    };
    let package = |name: &str| ImportKind::Package { name: name.into() };
    assert_eq!(
        out.imports,
        [
            import("node:fs", ImportKind::Builtin, 1),
            import("lodash/fp", package("lodash"), 4),
            import("./all.js", ImportKind::Relative, 5),
            import("https://esm.sh/x", ImportKind::Url, 6),
            import("npm:chalk@5", package("chalk"), 7),
        ]
    );
}

#[test]
fn imports_keep_the_original_text_when_rewritten() {
    let out = with_base("/p", "import a from './a.js';\na;");
    assert_eq!(out.imports[0].specifier, "./a.js");
    assert!(out.code.contains("file:///p/a.js"));
}

#[test]
fn parser_errors_give_original_positions() {
    let Err(TransformError::Syntax(errors)) = transform("const a = 1;\nconst b = ;", &opts("a.ts"))
    else {
        panic!("expected a syntax error");
    };
    assert_eq!((errors[0].line, errors[0].column), (2, 11));
    assert!(!errors[0].message.is_empty());
}

#[test]
fn semantic_errors_are_syntax_errors_too() {
    // Oxc points first at the earlier declaration, so that is the line reported.
    let result = transform("let a = 1;\nlet a = 2;", &opts("a.ts"));
    let Err(TransformError::Syntax(errors)) = &result else {
        panic!("expected an error: {result:?}")
    };
    assert_eq!((errors[0].line, errors[0].column), (1, 5));
    assert!(
        errors[0].message.contains("already been declared"),
        "{errors:?}"
    );
    let message = result.unwrap_err().to_string();
    assert!(
        message.starts_with("syntax error at line 1") && message.contains("Fix the code"),
        "{message}"
    );
}

#[test]
fn error_positions_count_utf16() {
    let Err(TransformError::Syntax(errors)) = transform("'😀' +;", &opts("a.ts")) else {
        panic!("expected a syntax error");
    };
    let first = &errors[0];
    assert_eq!(
        *first,
        Diagnostic {
            message: first.message.clone(),
            line: 1,
            column: 7
        }
    );
}

#[test]
fn source_map_points_wrapped_statements_at_their_line() {
    let out = run_as(
        "scratch.ts",
        "const a: number = 1;\n\na * 2;\nconsole.log(a);\n",
    );
    assert!(out.source_map.contains("\"version\":3") && out.source_map.contains("scratch.ts"));
    let lines: Vec<&str> = out.code.lines().collect();
    assert_eq!(lines[1], "__jolt.v(3, 1, a * 2, false);");
    assert_eq!(
        out.original_position(2, 1),
        Some(Position { line: 3, column: 1 })
    );
    // Inside the wrapped expression, `a` maps back to its own column.
    assert_eq!(
        out.original_position(2, 16),
        Some(Position { line: 3, column: 1 })
    );
    assert_eq!(out.original_position(3, 1).map(|p| p.line), Some(4));
    assert_eq!(out.original_position(0, 1), None);
    assert_eq!(out.original_position(1, 0), None);
    assert_eq!(out.original_position(99, 1), None);
}

#[test]
fn error_messages_say_where_and_what_to_do() {
    let at = |line| Diagnostic {
        message: "Unexpected token".into(),
        line,
        column: 5,
    };
    let one = TransformError::Syntax(vec![at(3)]);
    let expected = "syntax error at line 3, column 5: Unexpected token. Fix the code at that line to run it again";
    assert_eq!(one.to_string(), expected);
    let two = TransformError::Syntax(vec![at(3), at(4)]);
    assert!(two.to_string().ends_with(" (and 1 more)"));
    let none = TransformError::Syntax(vec![]);
    assert_eq!(
        none.to_string(),
        "syntax error. Fix the code to run it again"
    );
}

/// 20,000 levels overflowed an ordinary 8 MB thread stack and aborted the process.
#[test]
fn deeply_nested_code_does_not_overflow_the_stack() {
    let depth = 20_000;
    let source = format!("{}{};\n", "[".repeat(depth), "]".repeat(depth));
    assert!(
        jolt_transform::transform(&source, &jolt_transform::TransformOptions::default()).is_ok()
    );
    let chain = format!("const x = {};\n", vec!["1"; 50_000].join(" + "));
    assert!(
        jolt_transform::transform(&chain, &jolt_transform::TransformOptions::default()).is_ok()
    );
}
