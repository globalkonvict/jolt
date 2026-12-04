# Continuous Integration

The [CI workflow](../../.github/workflows/ci.yml) runs on every push to `main` and on every pull request.

## Jobs

- **`verify`**: Runs `pnpm verify` on `ubuntu-latest`, `macos-latest`, and `windows-latest` (`fail-fast: false`). It installs the pinned Rust (`rustup toolchain install` reads `rust-toolchain.toml`), Node, pnpm, Deno, and Bun toolchains, plus `cargo-deny`, `cargo-llvm-cov`, and `actionlint`.
- **`advisories`**: Runs `cargo deny check advisories` on `ubuntu-latest`. This is a separate job because it downloads the RustSec advisory database, whereas `pnpm verify` stays offline-friendly.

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
