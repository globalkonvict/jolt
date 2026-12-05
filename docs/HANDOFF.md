# Handoff

What the owner needs to know: assumptions made without asking, and steps only a human can take (BUILD_BRIEF sections 0 and 14). This file grows with each milestone.

## Assumptions made

| #   | Assumption                                                                                                                                                                                                                       | Where recorded                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | The goal "milestone M0-1" means M0 then M1.                                                                                                                                                                                      | ADR 0002                                       |
| 2   | Rust was not installed. It was installed for this build with the official rustup into `~/.rustup` and `~/.cargo`, without editing shell profiles.                                                                                | `docs/STACK.md`                                |
| 3   | Deno was not installed. It was installed with Homebrew so the harness can be tested on all three runtimes. cargo-deny, cargo-llvm-cov and actionlint were installed with Homebrew for `pnpm verify`.                             | `docs/STACK.md`                                |
| 4   | Impeccable was installed into the project (`.claude/skills/impeccable`) without its editor hooks, and run with telemetry disabled.                                                                                               | `docs/STACK.md`                                |
| 5   | `BUILD_BRIEF.md` is kept byte-for-byte as delivered, so it is excluded from Markdown lint and Biome formatting (it has unlabelled code fences and compact tables).                                                               | `.markdownlint-cli2.jsonc`, `biome.json`       |
| 6   | `argparse` (PSF-2.0, permissive) is accepted as a development-only dependency of markdownlint-cli2. The licence check fails if it ever becomes a shipped dependency.                                                             | `scripts/check-npm-licenses.mjs`               |
| 7   | The copyright line in `LICENSE` reads "The Jolt authors" until the owner chooses a name.                                                                                                                                         | `LICENSE`                                      |
| 8   | Placeholder bundle identifier `dev.jolt.desktop` and `.example` URLs.                                                                                                                                                            | `product.json`, `docs/NAMING.md`               |
| 9   | Windows code paths (Job objects, Scoop and Chocolatey detection, drive-letter paths) are written and unit-tested as text, but never ran on Windows: no Windows machine here. CI runs them on `windows-latest` at the first push. | ADR 0016, `.github/workflows/ci.yml`           |
| 10  | The login-shell `PATH` fallback in runtime detection was tested with zsh only, not bash or fish.                                                                                                                                 | `crates/jolt-core/src/runtimes/detect.rs`      |
| 11  | On Bun, the transform rewrites free `require`, `__filename` and `__dirname` to `globalThis.<name>` so they point at your folder, as on Node and Deno.                                                                            | ADR 0013                                       |
| 12  | Known limit: if Jolt is killed with `SIGKILL` while user code spins in a synchronous loop, that runner keeps running until the loop ends.                                                                                        | ADR 0016, `docs/ROADMAP.md`                    |
| 13  | The goal "milestone M2-4" means M2, M3 then M4.                                                                                                                                                                                  | ADR 0017                                       |
| 14  | Browser-preview recordings were made on this machine with Node 26.9, Bun 1.4 and Deno 2.9; home and temporary folders are replaced by `~` and `/tmp` before they are committed.                                                  | `crates/jolt-core/examples/record_fixtures.rs` |
| 15  | The desktop smoke test is SKIPPED on macOS and first runs in CI on Linux and Windows.                                                                                                                                            | ADR 0019                                       |
| 16  | The goal "milestone M5-8" means M5, M6, M7 then M8.                                                                                                                                                                              | ADR 0026                                       |

## Human-only steps (in order)

1. **Choose the final name and domain.** Facts in `docs/NAMING.md`. Then edit `product.json`.
2. **Confirm the licence.** MIT is the default so the repository is open-source-ready; it stays private until you decide.
3. **Optional: put Rust on your shell `PATH`.** Add `. "$HOME/.cargo/env"` to your shell profile, or run it in a terminal before `pnpm verify`.
4. **Create a remote and push** when ready. Nothing has been pushed. CI (`.github/workflows/ci.yml`) runs on the first push.
5. **Choose a private contact address** for security reports and code of conduct reports, and put it in `SECURITY.md` ("How to report"). `CODE_OF_CONDUCT.md` points there.

Later milestones add signing certificates, updater keys and website deployment here.
