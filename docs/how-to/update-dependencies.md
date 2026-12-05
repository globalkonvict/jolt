# How to update dependencies

Update one group at a time and run `pnpm verify` after each. Small updates are easier to undo.

## npm packages

The repository is a pnpm workspace (`pnpm-workspace.yaml`: `apps/*` and `packages/*`). Versions are exact, with no `^` or `~`, in each `package.json` (for example `apps/desktop/package.json`). `pnpm-lock.yaml` records the full tree.

1. List what is old: `pnpm outdated -r`.
2. Edit the exact version in the `package.json` that uses it.
3. Run `pnpm install`. This rewrites `pnpm-lock.yaml`. Commit both files.

## Rust crates

Dependencies are in `Cargo.toml` files: shared ones under `[workspace.dependencies]` in the root `Cargo.toml`, the rest in each crate. `Cargo.lock` is committed.

- Update within the allowed range: `cargo update -p <crate>`.
- Move to a new major version: edit the version in `Cargo.toml`, then `cargo build`.
- `oxc` is pinned with `=` because it breaks its API often ([ADR 0003](../adr/0003-transform-library-oxc.md)). Read its changelog, and expect to fix `crates/jolt-transform`.
- The compiler is pinned in `rust-toolchain.toml`. If you change `channel`, also change `rust-version` in the root `Cargo.toml` and the Rust row in `docs/STACK.md`.

## The Tauri pair

Move these together, or the window and the Rust side disagree and `invoke` calls fail at run time:

- npm: `@tauri-apps/api` and `@tauri-apps/cli`, both in `apps/desktop/package.json`.
- Rust: `tauri` and `tauri-build` in `apps/desktop/src-tauri/Cargo.toml`. The plugin crates there (`tauri-plugin-dialog`, and the optional `tauri-plugin-updater`) have no npm twin today.

Keep the same minor version on both sides, then run `pnpm install` and `cargo build -p jolt-desktop`.

## What to check afterwards

```bash
pnpm verify
pnpm verify --full
```

`pnpm verify` must end with `VERIFY: PASS`. `--full` adds the release build and the budget check. These matter most for updates:

| Check                                                       | Why                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `licences: rust (cargo deny)` (`cargo deny check licenses`) | Only licences compatible with MIT may ship (`deny.toml`).                            |
| `licences: npm` (`node scripts/check-npm-licenses.mjs`)     | The same rule for npm packages.                                                      |
| `full: budgets` (`node scripts/check-budgets.mjs`)          | The first-load JavaScript and the installer must stay within their size budgets.     |
| `contracts: generated types up to date`                     | A `ts-rs` or `serde` update can change `packages/protocol/`; commit what it changes. |
| `contracts: third-party notices up to date`                 | A new or changed package needs `THIRD_PARTY_NOTICES.md` regenerated (step 2 below).  |

If a licence check fails, do not edit the allowlist. Pick another version or package, or ask the owner.

Then update the records:

1. Edit the changed versions in `docs/STACK.md` ("Update it whenever a version changes").
2. Regenerate the notices: `node scripts/third-party-notices.mjs`. Commit `THIRD_PARTY_NOTICES.md`.
