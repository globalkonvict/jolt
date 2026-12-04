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
