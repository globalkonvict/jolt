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

`--full` adds the host release build, the size and speed budgets, the website build, the website's end-to-end tests and the Lighthouse check to the normal checks. It must end with `VERIFY: PASS`. A missed budget is reported with the measured number; fix the cause, never the budget.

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

Each platform's installer is built on that platform:

```sh
pnpm --filter desktop build:release
```

The files appear in `target/release/bundle/`: a `.dmg` on macOS, `.msi` and `.exe` (NSIS) on Windows, `.AppImage`, `.deb` and `.rpm` on Linux. Check each one on a clean machine of that platform:

1. Install it and open Jolt.
2. With a runtime installed, the welcome tab shows `"HELLO, WORLD"` beside line 3.
3. Without one, the onboarding screen appears.
4. Settings opens, and both themes look right.

Unsigned builds work, but macOS and Windows warn before opening them. Signing and notarisation need the owner's certificates (HANDOFF.md).

## 6. Publish (owner only)

Pushing the tag and uploading the installers is the owner's decision; nothing in this repository does it automatically. Then update the download links on the website (the releases URL in `product.json`).
