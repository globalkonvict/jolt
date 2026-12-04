//! Turns the code a user typed into code that reports its own results.
//!
//! Why it exists: parsing, type stripping and instrumentation are the hot path
//! between a keystroke and a result, so they run in Rust (BUILD_BRIEF section 6.2).
//! Talks to: nothing at run time; `jolt-core` and the app call into it.
//! The transform itself lands in milestone M1; ADR 0003 records the parser choice.
#![deny(missing_docs)]
