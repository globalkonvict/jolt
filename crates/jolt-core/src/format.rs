//! Code formatting: the embedded dprint TypeScript formatter, or the
//! project's own Prettier or Biome when it has one.
//!
//! Why it exists: format on demand and on save (BUILD_BRIEF section 3.2,
//! ADR 0008).
//! Talks to: `dprint-plugin-typescript`, and the project's tool run by Node.js.
