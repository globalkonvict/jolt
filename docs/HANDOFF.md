# Handoff

What the owner needs to know: assumptions made without asking, and steps only a human can take (BUILD_BRIEF sections 0 and 14). It is complete as of M8; the final report (`docs/FINAL_REPORT.md`) summarises it.

## Assumptions made

| #   | Assumption                                                                                                                                                                                                                                  | Where recorded                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | The goal "milestone M0-1" means M0 then M1.                                                                                                                                                                                                 | ADR 0002                                       |
| 2   | Rust was not installed. It was installed for this build with the official rustup into `~/.rustup` and `~/.cargo`, without editing shell profiles.                                                                                           | `docs/STACK.md`                                |
| 3   | Deno was not installed. It was installed with Homebrew so the harness can be tested on all three runtimes. cargo-deny, cargo-llvm-cov and actionlint were installed with Homebrew for `pnpm verify`.                                        | `docs/STACK.md`                                |
| 4   | Impeccable was installed into the project (`.claude/skills/impeccable`) without its editor hooks, and run with telemetry disabled.                                                                                                          | `docs/STACK.md`                                |
| 5   | `BUILD_BRIEF.md` is kept byte-for-byte as delivered, so it is excluded from Markdown lint and Biome formatting (it has unlabelled code fences and compact tables).                                                                          | `.markdownlint-cli2.jsonc`, `biome.json`       |
| 6   | `argparse` (PSF-2.0, permissive) is accepted as a development-only dependency of markdownlint-cli2. The licence check fails if it ever becomes a shipped dependency.                                                                        | `scripts/check-npm-licenses.mjs`               |
| 7   | The copyright line in `LICENSE` reads "The Jolt authors" until the owner chooses a name.                                                                                                                                                    | `LICENSE`                                      |
| 8   | Placeholder bundle identifier `dev.jolt.desktop` and `.example` URLs.                                                                                                                                                                       | `product.json`, `docs/NAMING.md`               |
| 9   | Windows code paths (Job objects, Scoop and Chocolatey detection, drive-letter paths) are written and unit-tested as text, but never ran on Windows: no Windows machine here. CI runs them on `windows-latest` at the first push.            | ADR 0016, `.github/workflows/ci.yml`           |
| 10  | The login-shell `PATH` fallback in runtime detection was tested with zsh only, not bash or fish.                                                                                                                                            | `crates/jolt-core/src/runtimes/detect.rs`      |
| 11  | On Bun, the transform rewrites free `require`, `__filename` and `__dirname` to `globalThis.<name>` so they point at your folder, as on Node and Deno.                                                                                       | ADR 0013                                       |
| 12  | Known limit: if Jolt is killed with `SIGKILL` while user code spins in a synchronous loop, that runner keeps running until the loop ends.                                                                                                   | ADR 0016, `docs/ROADMAP.md`                    |
| 13  | The goal "milestone M2-4" means M2, M3 then M4.                                                                                                                                                                                             | ADR 0017                                       |
| 14  | Browser-preview recordings were made on this machine with Node 26.9, Bun 1.4 and Deno 2.9; home and temporary folders are replaced by `~` and `/tmp` before they are committed.                                                             | `crates/jolt-core/examples/record_fixtures.rs` |
| 15  | The desktop smoke test is SKIPPED on macOS and first runs in CI on Linux and Windows.                                                                                                                                                       | ADR 0019                                       |
| 16  | The goal "milestone M5-8" means M5, M6, M7 then M8.                                                                                                                                                                                         | ADR 0026                                       |
| 17  | The website is built with Astro and Starlight, and the deployment guide uses Cloudflare Pages. Any static host works; nothing is deployed.                                                                                                  | ADR 0027, `docs/how-to/deploy-website.md`      |
| 18  | Start-up, memory and typing latency are measured inside the release app, started with `JOLT_MEASURE=<folder>`, a fresh data folder. The numbers come from one machine (Apple M4, macOS 27); Windows and Linux are not measured here.        | ADR 0028, `docs/PERFORMANCE.md`                |
| 19  | The release workflow builds macOS (Apple silicon and Intel), Windows x64 and Linux x64 installers and makes a draft release only. Linux builds on Ubuntu 22.04 so the AppImage runs on older systems. It has never run: there is no remote. | ADR 0029, `.github/workflows/release.yml`      |
| 20  | The updater is an optional cargo feature, off by default. Nothing in the app checks for updates, because the privacy rule allows only network calls the user starts.                                                                        | ADR 0029                                       |

## Human-only steps (in order)

None of these blocks the code: everything up to each one is done and checked. Do them in this order, because later steps use earlier ones.

1. **Choose the final name and domain.** The name check is in `docs/NAMING.md`. Then edit `product.json`: `name`, `cliName`, `identifier` (reverse-DNS on a domain you own), `websiteUrl`, `releasesUrl` and `repositoryUrl`. `pnpm dev` and `pnpm build:release` copy the name into `tauri.conf.json`, and `pnpm verify` fails if the two disagree. Also replace the endpoint in `apps/desktop/src-tauri/tauri.updater.conf.json` and the user-guide links in `README.md`, which use the same addresses.
2. **Confirm the licence.** MIT is the default so the repository is open-source-ready. To change it, replace `LICENSE`, set `license` under `[workspace.package]` in `Cargo.toml`, and set `license` in each `package.json`. The copyright line reads "The Jolt authors" until you choose a name.
3. **Choose a private contact address** for security and code of conduct reports, and put it in `SECURITY.md` ("How to report"). `CODE_OF_CONDUCT.md` points there.
4. **Optional: put Rust on your shell `PATH`.** Add `. "$HOME/.cargo/env"` to your shell profile, or run it in a terminal before `pnpm verify`.
5. **Create a remote and push.** Nothing has been pushed. For GitHub:

   ```sh
   gh repo create <owner>/<name> --private --source . --remote origin
   git push -u origin main
   ```

   The CI workflow (`.github/workflows/ci.yml`) then runs `pnpm verify` on Linux, macOS and Windows for the first time. The Windows code paths and the desktop smoke test on Linux and Windows have only run as unit tests here (assumptions 9 and 15), so read that first run closely.
6. **Get signing certificates** (optional; unsigned builds work, but macOS and Windows warn before opening them):
   - **macOS:** an Apple Developer Program membership and a "Developer ID Application" certificate. Export it as a `.p12`, then add these repository secrets: `APPLE_CERTIFICATE` (the output of `openssl base64 -A -in certificate.p12`), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, and for notarisation either `APPLE_ID`, `APPLE_PASSWORD` (an app-specific password) and `APPLE_TEAM_ID`, or an App Store Connect API key (`APPLE_API_KEY`, `APPLE_API_ISSUER`, `APPLE_API_KEY_PATH`). Pass them to the "Build the installers" step of `.github/workflows/release.yml` as `env`, and import the certificate into a keychain first, as [Tauri's macOS signing guide](https://v2.tauri.app/distribute/sign/macos/) shows.
   - **Windows:** an Authenticode code-signing certificate, or Azure Artifact Signing. Set `bundle.windows.certificateThumbprint`, `digestAlgorithm` (`sha256`) and `timestampUrl` in `apps/desktop/src-tauri/tauri.conf.json`, or `bundle.windows.signCommand` for a cloud signer ([Tauri's Windows signing guide](https://v2.tauri.app/distribute/sign/windows/)).
7. **Cut the first release.** Follow `docs/how-to/cut-a-release.md`: the version, the changelog, `pnpm verify --full`, then `git tag -a v0.1.0 -m "Jolt 0.1.0"` and `git push origin v0.1.0`. The release workflow builds every installer and creates a draft release. Check each installer on a clean machine, then press **Publish release**.
8. **Deploy the website.** Follow `docs/how-to/deploy-website.md` (Cloudflare Pages, or any static host). Before that, re-run `node scripts/measure.mjs --write` on the release you published, so the landing page's Table 2 names the released commit.
9. **Optional: turn on the updater** (ADR 0029). Generate the key pair with `pnpm --filter desktop tauri signer generate -w ~/.tauri/jolt.key` and keep the private key safe: losing it means existing installs can never update. Put the public key in `apps/desktop/src-tauri/tauri.updater.conf.json`, add the private key and its password as the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and set the repository variable `JOLT_UPDATER` to `on`. Three code changes remain, listed in ADR 0029: publishing `latest.json`, a "Check for updates" command the user starts, and regenerating `THIRD_PARTY_NOTICES.md` for the build with the updater.
10. **Accounts for AI tools.** `agy` was already signed in on this machine and nothing else needed an account. Contributors who want the same delegation set up their own; the repository works without it.
11. **Administrator rights on Linux.** Jolt itself needs none, but the system webview must be installed. If it is missing, run this once, as an administrator:

    ```sh
    sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
    ```

    The Fedora command is in `docs/SUPPORT_MATRIX.md`.
