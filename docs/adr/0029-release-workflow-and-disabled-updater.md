---
status: accepted
date: 2026-12-05
decision-makers: orchestrator
---

# 0029: A tag-triggered release workflow that drafts, and an updater behind an off-by-default feature

## Context and Problem Statement

M8 needs a release workflow (BUILD_BRIEF section 15), and section 14 says to scaffold the updater but leave it disabled, because its signing keys are the owner's. Publishing is also the owner's step. So the workflow must build everything but publish nothing. The updater must be ready to turn on, but nothing in the shipped app may check for updates. The privacy rule allows only network calls the user starts.

## Decision Drivers

- Nothing is published or deployed automatically (section 14).
- The shipped app is unchanged: no new code, no network calls, no size cost.
- The scaffold must not rot: what is there must compile and start.
- Smallest correct solution: no release action or third-party tool where `tauri build` and `gh` do the job.

## Considered Options

- **Updater:** (a) an optional `tauri-plugin-updater` behind a cargo feature `updater`, off by default, plus a config overlay; (b) the plugin always compiled in, with no endpoints; (c) documentation only.
- **Workflow:** (a) a matrix of `tauri build --target` jobs, then one job that creates a draft release with `gh`; (b) `tauri-apps/tauri-action`, which can also sign, write `latest.json` and publish.

## Decision Outcome

Updater option (a) and workflow option (a).

`.github/workflows/release.yml` runs when a tag `v*` is pushed. It checks that the tag matches the version in `Cargo.toml`. It then builds the installers for macOS (Apple silicon and Intel), Windows and Linux, checks the budgets on each, and uploads them as workflow artifacts. A last job creates a **draft** GitHub release with the installers, using that version's `CHANGELOG.md` section as the notes. The owner checks the installers and publishes the draft. Run by hand (`workflow_dispatch`), it builds and uploads without a release.

The updater is the `updater` feature of `apps/desktop/src-tauri`. With it on, `main.rs` registers `tauri-plugin-updater`. `tauri.updater.conf.json` holds what the plugin and the bundler need: `createUpdaterArtifacts`, a placeholder `pubkey`, and the endpoint. The release workflow builds with both only when the repository variable `JOLT_UPDATER` is `on`, and passes the signing key from secrets. Nothing calls the updater. Turning it on (owner steps in `docs/HANDOFF.md`) means:

1. Generating the key pair (`pnpm --filter desktop tauri signer generate`). The public key goes in `tauri.updater.conf.json`, and the private key and its password go in the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
2. Choosing where `latest.json` lives, setting the endpoint, and adding a step that writes `latest.json` from the signatures. The macOS archives of both architectures are both named `Jolt.app.tar.gz`, so that step also names them.
3. Adding a "Check for updates" command the user starts, with a design pass, so the privacy rule still holds.
4. Regenerating `THIRD_PARTY_NOTICES.md` for the build with the feature, since the plugin's crates then ship.

### Consequences

- Good, because the shipped app and its notices do not change. The plugin's crates are in `Cargo.lock` but are compiled only with the feature. `cargo deny` passes with and without it.
- Good, because `pnpm verify --full` lints the crate with the feature on (`full: updater scaffold compiles`).
- Bad, because the workflow has never run: there is no remote. Its first run is an owner step, and actionlint is its only check here.
- Bad, because `latest.json` and the update command are left to whoever turns the updater on.

### Confirmation

- `actionlint` passes (`lint: CI workflows`).
- `pnpm verify --full` lints the crate with the feature on.
- A debug build with `--features updater --config src-tauri/tauri.updater.conf.json` starts and shows the first result in measurement mode. The same build without the overlay refuses to start ("failed to initialize plugin `updater`"), which shows the plugin really is registered. Both were run when this was written.

## Pros and Cons of the Options

- **Updater (b), always compiled:** no feature flag, but the shipped binary grows and gains code that does nothing.
- **Updater (c), documentation only:** nothing to rot, but nothing to prove the steps work either.
- **Workflow (b), tauri-action:** less shell, but one more third-party action with write access to releases. Its main gains, signing and `latest.json`, are exactly the parts that wait for the owner.
