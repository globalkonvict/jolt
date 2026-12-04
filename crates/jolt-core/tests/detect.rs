//! Runs real detection on this machine.
//!
//! Why it exists: fake executables prove the logic; this proves it against the
//! installed Node.js (required for the gate) and any Bun or Deno.
//! Talks to: `jolt_core::runtimes`.

use jolt_core::runtimes::{DetectOptions, detect, preferred};

#[test]
fn detects_the_real_runtimes() {
    let found = detect(&DetectOptions::default());
    for i in &found {
        println!(
            "{} {} at {} ({}, {:?})",
            i.id,
            i.version,
            i.path.display(),
            i.found_by,
            i.support
        );
    }
    assert!(
        preferred(&found, "node").is_some(),
        "Node.js 22.12 or newer is required to build Jolt"
    );
    for id in ["bun", "deno"] {
        if preferred(&found, id).is_none() {
            println!("{id}: not installed, skipped");
        }
    }
}

#[test]
fn managed_paths_come_before_path_and_known_locations() {
    let found = detect(&DetectOptions::default());
    let node = preferred(&found, "node").expect("Node.js is required to build Jolt");
    // The same file found again as managed must come first and be labelled so.
    let options = DetectOptions {
        managed: vec![node.path.clone()],
        ..DetectOptions::default()
    };
    let found = detect(&options);
    assert_eq!(found[0].path, node.path);
    assert_eq!(found[0].found_by, "managed");
    assert_eq!(found.iter().filter(|i| i.path == node.path).count(), 1);
}
