//! Criterion benchmark of `transform` on the 200-line reference snippet.
//!
//! Why it exists: the transform must stay fast enough to run on every keystroke
//! (p95 of 5 ms or less, BUILD_BRIEF section 3.4; ADR 0003). `examples/budget.rs`
//! enforces the budget; this gives detailed timings when tuning.
//! Talks to: `jolt_transform::transform` and `fixtures/reference.tsx`.

use criterion::{Criterion, criterion_group, criterion_main};
use jolt_transform::{TransformOptions, transform};
use std::hint::black_box;

fn bench_transform(c: &mut Criterion) {
    let source = include_str!("fixtures/reference.tsx");
    let options = TransformOptions::default();
    c.bench_function("transform reference.tsx", |b| {
        b.iter(|| transform(black_box(source), &options))
    });
}

criterion_group!(benches, bench_transform);
criterion_main!(benches);
