# Handoff

What the owner needs to know: assumptions made without asking, and steps only a human can take (BUILD_BRIEF sections 0 and 14). This file grows with each milestone.

## Assumptions made

| #   | Assumption                                                                                                                                                                                           | Where recorded                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | The goal "milestone M0-1" means M0 then M1.                                                                                                                                                          | ADR 0002                                 |
| 2   | Rust was not installed. It was installed for this build with the official rustup into `~/.rustup` and `~/.cargo`, without editing shell profiles.                                                    | `docs/STACK.md`                          |
| 3   | Deno was not installed. It was installed with Homebrew so the harness can be tested on all three runtimes. cargo-deny, cargo-llvm-cov and actionlint were installed with Homebrew for `pnpm verify`. | `docs/STACK.md`                          |
| 4   | Impeccable was installed into the project (`.claude/skills/impeccable`) without its editor hooks, and run with telemetry disabled.                                                                   | `docs/STACK.md`                          |
| 5   | `BUILD_BRIEF.md` is kept byte-for-byte as delivered, so it is excluded from Markdown lint and Biome formatting (it has unlabelled code fences and compact tables).                                   | `.markdownlint-cli2.jsonc`, `biome.json` |
| 6   | `argparse` (PSF-2.0, permissive) is accepted as a development-only dependency of markdownlint-cli2. The licence check fails if it ever becomes a shipped dependency.                                 | `scripts/check-npm-licenses.mjs`         |
| 7   | The copyright line in `LICENSE` reads "The Jolt authors" until the owner chooses a name.                                                                                                             | `LICENSE`                                |
| 8   | Placeholder bundle identifier `dev.jolt.desktop` and `.example` URLs.                                                                                                                                | `product.json`, `docs/NAMING.md`         |

## Human-only steps (in order)

1. **Choose the final name and domain.** Facts in `docs/NAMING.md`. Then edit `product.json`.
2. **Confirm the licence.** MIT is the default so the repository is open-source-ready; it stays private until you decide.
3. **Optional: put Rust on your shell `PATH`.** Add `. "$HOME/.cargo/env"` to your shell profile, or run it in a terminal before `pnpm verify`.
4. **Create a remote and push** when ready. Nothing has been pushed. CI (`.github/workflows/ci.yml`) runs on the first push.

Later milestones add signing certificates, updater keys and website deployment here.
