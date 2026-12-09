# How to cut a release

A release is a version number, a changelog entry, a git tag and an installer for each platform. Releases are not published yet: the owner decides when, and signing needs certificates only the owner can get ([HANDOFF.md](../HANDOFF.md)).

## 1. Pick the version

Jolt follows [Semantic Versioning](https://semver.org). Before 1.0.0, a minor bump (`0.2.0`) may break things and a patch bump (`0.1.1`) only fixes them.

The version is written in four places. Change all four to the same number:

| File                             | Field                                 |
| -------------------------------- | ------------------------------------- |
| `Cargo.toml` (repository root)   | `version` under `[workspace.package]` |
| `apps/desktop/package.json`      | `version`                             |
| `packages/harness/package.json`  | `version`                             |
| `packages/protocol/package.json` | `version`                             |

The desktop app and the `jolt` command take their version from `Cargo.toml`, and the installer file names include it.

The protocol between Jolt and the harness has its own number, `PROTOCOL_VERSION` in `crates/jolt-core/src/protocol.rs`. Change it only when events or commands change shape; it is not the release version.

## 2. Write the changelog

In `CHANGELOG.md`, rename `## [Unreleased]` to the new version and today's date, and start a new empty `## [Unreleased]` above it:

```markdown
## [Unreleased]

## [0.2.0] - 2027-01-15

### Added

- ...
```

Group entries under Added, Changed, Deprecated, Removed, Fixed and Security, as [Keep a Changelog](https://keepachangelog.com) does. Write for people who use Jolt, not for its developers.

## 3. Run the release checks

```sh
pnpm verify --full
```

`--full` adds the host release build, a lint of the updater scaffold, the size and speed budgets, the website build, the website's end-to-end tests and the Lighthouse check to the normal checks. It must end with `VERIFY: PASS`. A missed budget is reported with the measured number; fix the cause, never the budget.

## 4. Commit and tag

```sh
git switch -c release/0.2.0
git commit -am "chore(release): 0.2.0"
```

Merge the branch into `main` once it is green, then tag that commit on `main`:

```sh
git tag -a v0.2.0 -m "Jolt 0.2.0"
```

## 5. Build the installers

Pushing the tag starts the [release workflow](../../.github/workflows/release.yml). Pushing is the owner's step, so this happens only once the repository has a remote (HANDOFF.md). The workflow:

1. checks that the tag (`v0.2.0`) matches the version in `Cargo.toml`;
2. builds the installers on GitHub's runners: `.dmg` for Apple silicon and Intel Macs, `.msi` and `.exe` (NSIS) for Windows, `.AppImage`, `.deb` and `.rpm` for Linux;
3. checks the size budgets on each platform, and uploads each platform's files as a workflow artifact;
4. creates a **draft** GitHub release with the installers, using the version's section of `CHANGELOG.md` as the notes. A draft is visible only to people with write access.

To build without releasing, run the workflow by hand from the Actions tab (`workflow_dispatch`). It builds and uploads the artifacts but makes no release.

To build one platform's installer on your own machine:

```sh
pnpm --filter desktop build:release
```

The files appear in `target/release/bundle/`. Check each installer on a clean machine of that platform:

1. Install it and open Jolt.
2. With a runtime installed, the welcome tab shows `"HELLO, WORLD"` beside line 3.
3. Without one, the onboarding screen appears.
4. Settings opens, and both themes look right.

Unsigned builds work, but macOS and Windows warn before opening them; the user guide's install page tells people how to open them. macOS builds carry an ad-hoc signature (`signingIdentity: "-"` in `tauri.conf.json`), which Apple silicon needs for a downloaded app to open at all. Signing and notarisation need the owner's certificates (HANDOFF.md); `APPLE_SIGNING_IDENTITY` then replaces the ad-hoc identity.

## 6. Publish (owner only)

Check the draft's installers as in step 5, then press **Publish release** on GitHub. Nothing in this repository publishes on its own. Then update the download links on the website (the releases URL in `product.json`).

The updater is built in but turned off ([ADR 0029](../adr/0029-release-workflow-and-disabled-updater.md)). Turning it on needs the owner's signing key; the steps are in HANDOFF.md.
