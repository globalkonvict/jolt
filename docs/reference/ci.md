# Continuous Integration

The [CI workflow](../../.github/workflows/ci.yml) runs on every push to `main` and on every pull request. The [release workflow](#release-workflow) runs on version tags.

## Jobs

- **`verify`**: Runs `pnpm verify` on `ubuntu-latest`, `macos-latest`, and `windows-latest` (`fail-fast: false`). It installs the pinned Rust (`rustup toolchain install` reads `rust-toolchain.toml`), Node, pnpm, Deno, and Bun toolchains, plus `cargo-deny`, `cargo-llvm-cov`, and `actionlint`.
- **`advisories`**: Runs `cargo deny check advisories` on `ubuntu-latest`. This is a separate job because it downloads the RustSec advisory database, whereas `pnpm verify` stays offline-friendly.

## Release workflow

The [release workflow](../../.github/workflows/release.yml) runs when a tag `v*` is pushed, or by hand. It builds the installers for four targets (macOS on Apple silicon and Intel, Windows x64, Linux x64 on Ubuntu 22.04, so the AppImage runs on older systems too), checks the budgets on each, and uploads them as artifacts named `installers-<target>`. For a tag it then creates a draft release; publishing it is the owner's step ([cut-a-release.md](../how-to/cut-a-release.md)).

| Setting                                                           | Kind                | Used for                                                             |
| ----------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------- |
| `JOLT_UPDATER`                                                    | repository variable | `on` builds the updater in (ADR 0029). Unset, the updater stays off. |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | secrets             | Signing the updater archives. Needed only with `JOLT_UPDATER` on.    |

`JOLT_BUNDLE_DIR` points the budget check at `target/<target>/release/bundle/`, where a build for a named target puts its installers.

## Failure logs

If `verify` fails on any runner, the `target/verify/` directory is uploaded as a workflow artifact named `verify-logs-<os>`.

## Running locally

To reproduce the `verify` job on your machine:

```sh
pnpm install
pnpm verify
```

To lint the workflow file itself:

```sh
actionlint
```
