//! Checks the transform's speed budget: p95 of 5 ms or less on the reference snippet.
//!
//! Why it exists: BUILD_BRIEF section 3.4 makes the budget a release gate, and a
//! single JSON line is easy for scripts to read. Criterion (`benches/`) is for
//! tuning; this is the pass/fail check. Run it with
//! `cargo run --release -p jolt-transform --example budget`.
//! Talks to: `jolt_transform::transform` and `benches/fixtures/reference.tsx`.

use jolt_transform::{TransformOptions, transform};
use std::process::ExitCode;
use std::time::{Duration, Instant};

const WARM_UP_RUNS: usize = 200;
const RUNS: usize = 2_000;
const P95_BUDGET_MS: f64 = 5.0;

fn main() -> ExitCode {
    let source = include_str!("../benches/fixtures/reference.tsx");
    let options = TransformOptions::default();
    for _ in 0..WARM_UP_RUNS {
        if let Err(error) = transform(source, &options) {
            eprintln!("the reference snippet must transform cleanly: {error}");
            return ExitCode::FAILURE;
        }
    }
    let mut times: Vec<Duration> = (0..RUNS)
        .map(|_| {
            let start = Instant::now();
            let _ = std::hint::black_box(transform(source, &options));
            start.elapsed()
        })
        .collect();
    times.sort();
    let ms = |d: Duration| d.as_secs_f64() * 1000.0;
    let p95 = ms(times[RUNS * 95 / 100]);
    println!(
        "{{\"runs\":{RUNS},\"p50_ms\":{:.3},\"p95_ms\":{p95:.3},\"max_ms\":{:.3}}}",
        ms(times[RUNS / 2]),
        ms(times[RUNS - 1])
    );
    if p95 > P95_BUDGET_MS {
        eprintln!(
            "p95 of {p95:.3} ms is over the {P95_BUDGET_MS} ms budget; profile with `cargo bench -p jolt-transform`"
        );
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}
