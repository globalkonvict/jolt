---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0022: Install Node.js for Jolt only, from nodejs.org, checked against SHASUMS256.txt

## Context and Problem Statement

When no runtime is installed, BUILD_BRIEF section 5.2 asks for an onboarding choice to install Node.js LTS for Jolt only. It must:

- download the official archive into the app data folder;
- verify its SHA-256 against the publisher's checksum file;
- need no administrator rights, and never edit `PATH` or shell profiles;
- start only on an explicit click, show progress, be cancellable, and be removable from Settings.

Managed runtimes appear in the runtime list labelled as managed. How is it downloaded, checked and unpacked?

## Decision Drivers

- Official source over HTTPS only; checksum before anything is unpacked.
- Smallest correct solution and installer size (target 15 MB).
- Progress and cancel need control over the transfer.

## Considered Options

- `ureq` (blocking HTTPS with rustls) and `sha2` in Rust; unpack with the system `tar`.
- Start `curl` and `tar` as processes; hash with `sha2`.
- `reqwest`, `tar`, `flate2` and `zip` in Rust.

## Decision Outcome

Chosen option: `ureq` and `sha2`, unpacking with the system `tar`.

`ureq` is built without default features, with `rustls-no-provider`, `_ring` and `platform-verifier`. Its own `rustls` feature is those first two plus the bundled `webpki-roots` list, which carries a CDLA-Permissive-2.0 data licence that is not on the allow list. Certificates are checked against the operating system's trust store instead, which also respects a company's own certificate authorities.

- **Version.** `https://nodejs.org/dist/index.json` gives the newest release with an `lts` name.
- **Files.** The archive for the host is:
  - `node-v<version>-darwin-<arch>.tar.gz` on macOS;
  - `node-v<version>-linux-<arch>.tar.gz` on Linux;
  - `node-v<version>-win-<arch>.zip` on Windows.

  Its expected hash is the matching line of `https://nodejs.org/dist/v<version>/SHASUMS256.txt`. Only `https://nodejs.org/dist/` URLs are ever fetched.
- **Transfer.** The download streams into `<app data>/runtimes/.download/`, hashing as it goes. Progress events (bytes so far and total) go to the app. A cancel flag is checked between chunks, and cancelling deletes the partial file.
- **Check before unpacking.** A hash mismatch deletes the file and reports the error; nothing is unpacked.
- **Unpacking.** The system `tar` unpacks into `<app data>/runtimes/node-v<version>/`. `tar` ships with macOS, Linux and Windows 10 1803 and later, and the Windows one (bsdtar) reads `.zip`. The folder is renamed into place only when unpacking succeeds.
- **Detection.** `<app data>/runtimes/*/` is scanned first, and those runtimes have `found_by: "managed"`, which the UI labels as managed. Removing one deletes its folder.
- No `PATH`, profile or system change is ever made.

### Consequences

- Good, because two small crates cover HTTPS, progress, cancel and the hash. Archive formats need no crates.
- Bad, because an old Windows without `tar` cannot unpack. The error says so, and the onboarding screen still offers manual install instructions.
- The installer size is measured with these crates in M3 (`pnpm verify --full` budgets).

### Confirmation

Unit tests cover:

- choosing the LTS release from a saved `index.json`;
- picking the archive and hash line for each platform;
- rejecting non-`nodejs.org` URLs;
- refusing a file whose hash differs;
- cancel deleting the partial file.

They run against a local test server, with no network. One `#[ignore]`d test performs the real download for manual runs.
