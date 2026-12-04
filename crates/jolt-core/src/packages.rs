//! The app-managed package folder: where packages are installed, and which
//! imported packages are missing.
//!
//! Why it exists: bare imports must resolve on Node.js, Bun and Deno from one
//! folder Jolt owns, never a global install or the user's project (ADR 0020).
//! Talks to: the runtime adapters (`package_command`), `session` (missing
//! packages at run start) and the desktop app (the packages panel).
