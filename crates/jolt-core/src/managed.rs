//! Node.js installed for Jolt only: download, checksum, unpack and remove.
//!
//! Why it exists: with no runtime on the machine, onboarding offers Node.js LTS
//! from nodejs.org, verified against SHASUMS256.txt, with no system changes
//! (BUILD_BRIEF section 5.2, ADR 0022).
//! Talks to: nodejs.org over HTTPS, the system `tar`, and runtime detection
//! (`DetectOptions::managed`).
