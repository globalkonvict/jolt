# Jolt

A small, fast desktop playground for JavaScript and TypeScript: code runs as you type and each line's result appears beside it. "Jolt" is a working name.

> **Status:** early development. Build progress is in [PROGRESS.md](PROGRESS.md); the full specification is [BUILD_BRIEF.md](BUILD_BRIEF.md). There is no release yet.

## Build from source

You need Rust (via [rustup](https://rustup.rs)), Node.js 22.12 or newer, and pnpm. `pnpm verify` also needs cargo-deny, cargo-llvm-cov and actionlint; [docs/STACK.md](docs/STACK.md) lists exact versions.

```sh
pnpm install   # installs JS tools and the git commit-message hook
pnpm verify    # runs every check and ends with VERIFY: PASS or VERIFY: FAIL
```

## Try the engine

There is no desktop app yet. The `jolt` command runs a file through the same engine, on the Node.js, Bun or Deno you already have, and prints each line's result beside it:

```sh
cargo run -q -p jolt-cli -- run scratch.ts
cargo run -q -p jolt-cli -- runtimes
```

Options and exit codes: [docs/reference/cli.md](docs/reference/cli.md).

## Repository map

- [AGENTS.md](AGENTS.md): rules for AI coding agents (and a good summary for humans).
- [docs/adr/](docs/adr/README.md): architecture decisions.
- [docs/STACK.md](docs/STACK.md): toolchain and dependency versions.
- [docs/reference/](docs/reference/cli.md): the `jolt` command and the [run protocol](docs/reference/protocol.md).

## Licence

[MIT](LICENSE).
