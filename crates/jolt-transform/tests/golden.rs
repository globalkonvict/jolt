//! Golden tests and a cheap never-panic property test for `transform`.
//!
//! Why it exists: whole-file outputs catch changes that the rule tests miss,
//! such as an Oxc upgrade printing differently. Each `tests/golden/<name>.<ext>.in`
//! must transform (as `<name>.<ext>`, base directory `/project`) into exactly
//! `<name>.<ext>.out`. After a deliberate change, rewrite the expected files with
//! `JOLT_BLESS=1 cargo test -p jolt-transform --test golden` and review the diff.
//! The inputs do not use real `.ts`/`.js` extensions so the repository's
//! JavaScript formatter and linter leave them exactly as written.
//! Talks to: the public `jolt_transform::transform` API and the fixture files.

use std::fs;
use std::path::{Path, PathBuf};

use jolt_transform::{TransformOptions, transform};

fn golden_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden")
}

/// Every `.in` file, sorted so failures are reported in a stable order.
fn inputs() -> Vec<PathBuf> {
    let entries = fs::read_dir(golden_dir()).expect("tests/golden exists");
    let mut inputs: Vec<PathBuf> = entries
        .map(|entry| entry.expect("readable directory entry").path())
        .filter(|path| path.extension().is_some_and(|e| e == "in"))
        .collect();
    inputs.sort();
    inputs
}

#[test]
fn outputs_match_the_golden_files() {
    let bless = std::env::var_os("JOLT_BLESS").is_some_and(|v| v == "1");
    let inputs = inputs();
    assert!(
        inputs.len() >= 4,
        "expected the golden fixtures in {:?}",
        golden_dir()
    );
    for input in inputs {
        let source = fs::read_to_string(&input).expect("readable fixture");
        let filename = input
            .file_stem()
            .and_then(|s| s.to_str())
            .expect("UTF-8 name");
        let options = TransformOptions {
            filename: filename.to_string(),
            base_dir: Some(PathBuf::from("/project")),
            logpoints: Vec::new(),
            instrument: true,
        };
        let actual = transform(&source, &options)
            .unwrap_or_else(|e| panic!("{filename}: {e}"))
            .code;
        let expected_path = input.with_extension("out");
        if bless {
            fs::write(&expected_path, &actual).expect("writable golden file");
            continue;
        }
        let expected = fs::read_to_string(&expected_path).unwrap_or_default();
        assert_eq!(
            actual, expected,
            "{filename} changed; rerun with JOLT_BLESS=1 if that is intended"
        );
    }
}

/// Every place to cut `source`: each line boundary, plus every 7th byte offset
/// that falls on a character boundary.
fn cut_points(source: &str) -> Vec<usize> {
    let line_ends = source.match_indices('\n').map(|(i, _)| i + 1);
    let sampled = (0..=source.len())
        .step_by(7)
        .filter(|&i| source.is_char_boundary(i));
    line_ends.chain(sampled).collect()
}

#[test]
fn every_prefix_of_every_fixture_transforms_without_panicking() {
    let reference = Path::new(env!("CARGO_MANIFEST_DIR")).join("benches/fixtures/reference.tsx");
    for path in inputs().into_iter().chain([reference]) {
        let source = fs::read_to_string(&path).expect("readable fixture");
        let options = TransformOptions {
            logpoints: vec![1, 3, 5, 8, 13],
            ..Default::default()
        };
        for cut in cut_points(&source) {
            // Ok and Err are both fine; a panic fails the test and names the cut.
            let prefix = &source[..cut];
            let result = std::panic::catch_unwind(|| transform(prefix, &options));
            assert!(
                result.is_ok(),
                "{} panicked when cut at byte {cut}",
                path.display()
            );
        }
    }
}
