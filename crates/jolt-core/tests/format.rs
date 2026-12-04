//! Tests for the formatter: embedded options, syntax errors, project tool discovery
//! and a fake project tool run by the real Node.js.
//!
//! Why it exists: format output and the project-tool plumbing must stay correct.
//! Talks to: `jolt_core::format`, the installed Node.js.

use jolt_core::format::{
    FormatError, FormatOptions, format, format_with_project, project_formatter,
};
use jolt_core::runtimes::{DetectOptions, detect, preferred};
use std::fs;
use std::path::{Path, PathBuf};

fn options() -> FormatOptions {
    FormatOptions {
        indent_width: 2,
        use_tabs: false,
        line_width: 80,
        semicolons: true,
        single_quotes: false,
    }
}

fn run(code: &str, file: &str, options: &FormatOptions) -> String {
    format(code, file, options).unwrap()
}

#[test]
fn indent_width_and_tabs_change_output() {
    let code = "function f(){return 1}";
    assert_eq!(
        run(code, "a.ts", &options()),
        "function f() {\n  return 1;\n}\n"
    );
    let four = FormatOptions {
        indent_width: 4,
        ..options()
    };
    assert!(run(code, "a.ts", &four).contains("\n    return"));
    let tabs = FormatOptions {
        use_tabs: true,
        ..options()
    };
    assert!(run(code, "a.ts", &tabs).contains("\n\treturn"));
}

#[test]
fn line_width_wraps() {
    let code = "call(argumentNumberOne, argumentNumberTwo, argumentNumberThree);";
    let narrow = FormatOptions {
        line_width: 30,
        ..options()
    };
    assert!(run(code, "a.js", &narrow).lines().count() > 1);
    assert_eq!(run(code, "a.js", &options()).lines().count(), 1);
}

#[test]
fn semicolons_and_quotes() {
    let code = "const a = 'x'";
    assert_eq!(run(code, "a.ts", &options()), "const a = \"x\";\n");
    let other = FormatOptions {
        semicolons: false,
        single_quotes: true,
        ..options()
    };
    assert_eq!(run(code, "a.ts", &other), "const a = 'x'\n");
}

#[test]
fn tsx_and_jsx() {
    let tsx = run("const a=<div  id='x'>{1}</div>", "a.tsx", &options());
    assert_eq!(tsx, "const a = <div id=\"x\">{1}</div>;\n");
    let jsx = run("const b=<p>hi</p>", "a.jsx", &options());
    assert_eq!(jsx, "const b = <p>hi</p>;\n");
}

#[test]
fn syntax_error_says_what_to_do_and_where() {
    let error = format("let x = ;\n", "a.ts", &options()).unwrap_err();
    assert!(matches!(error, FormatError::Syntax { .. }));
    let message = error.to_string();
    assert!(message.contains("must parse"), "{message}");
    assert!(message.contains("1"), "{message}");
}

fn temp_project(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("jolt-format-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

fn install_fake(dir: &Path, relative: &str) {
    let fake =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/format/fake-prettier.cjs");
    let target = dir.join(relative);
    fs::create_dir_all(target.parent().unwrap()).unwrap();
    fs::copy(fake, target).unwrap();
}

const PRETTIER: &str = "node_modules/prettier/bin/prettier.cjs";
const BIOME: &str = "node_modules/@biomejs/biome/bin/biome";

#[test]
fn finds_each_prettier_config_style() {
    for (name, file, content) in [
        ("rc", ".prettierrc", "{}"),
        ("rcjson", ".prettierrc.json", "{}"),
        ("conf", "prettier.config.js", "module.exports = {}"),
        ("pkg", "package.json", "{\"prettier\":{\"semi\":false}}"),
    ] {
        let dir = temp_project(name);
        install_fake(&dir, PRETTIER);
        assert!(project_formatter(&dir).is_none(), "{name}: no config yet");
        fs::write(dir.join(file), content).unwrap();
        assert!(project_formatter(&dir).is_some(), "{name}");
    }
}

#[test]
fn package_json_without_prettier_key_is_not_a_config() {
    let dir = temp_project("pkgplain");
    install_fake(&dir, PRETTIER);
    fs::write(dir.join("package.json"), "{\"name\":\"x\"}").unwrap();
    assert!(project_formatter(&dir).is_none());
}

#[test]
fn finds_biome_and_needs_the_tool() {
    for file in ["biome.json", "biome.jsonc"] {
        let dir = temp_project(file);
        fs::write(dir.join(file), "{}").unwrap();
        assert!(project_formatter(&dir).is_none(), "{file}: tool missing");
        install_fake(&dir, BIOME);
        assert!(project_formatter(&dir).is_some(), "{file}");
    }
}

fn node() -> Option<PathBuf> {
    let found = preferred(&detect(&DetectOptions::default()), "node").map(|i| i.path.clone());
    if found.is_none() {
        println!("Node.js not found, skipped");
    }
    found
}

#[test]
fn runs_the_project_tool_for_prettier_and_biome() {
    let Some(node) = node() else { return };
    for relative in [PRETTIER, BIOME] {
        let dir = temp_project(&format!("run{}", relative.len()));
        install_fake(&dir, relative);
        fs::write(dir.join(".prettierrc"), "{}").unwrap();
        fs::write(dir.join("biome.json"), "{}").unwrap();
        let tool = project_formatter(&dir).unwrap();
        let out = format_with_project(&tool, &node, &dir, "let a = 1\n", "a.ts").unwrap();
        assert_eq!(out, "LET A = 1\n");
    }
}

#[test]
fn a_failing_project_tool_reports_its_stderr() {
    let Some(node) = node() else { return };
    let dir = temp_project("fail");
    install_fake(&dir, PRETTIER);
    fs::write(dir.join(".prettierrc"), "{}").unwrap();
    let tool = project_formatter(&dir).unwrap();
    let error = format_with_project(&tool, &node, &dir, "FAIL", "a.ts").unwrap_err();
    assert!(
        error.to_string().contains("fake prettier: cannot format"),
        "{error}"
    );
}

#[test]
fn a_missing_node_says_what_to_do() {
    let dir = temp_project("nonode");
    install_fake(&dir, PRETTIER);
    fs::write(dir.join(".prettierrc"), "{}").unwrap();
    let tool = project_formatter(&dir).unwrap();
    let error =
        format_with_project(&tool, Path::new("/no/such/node"), &dir, "x", "a.ts").unwrap_err();
    assert!(error.to_string().contains("Check that Node.js"), "{error}");
}
