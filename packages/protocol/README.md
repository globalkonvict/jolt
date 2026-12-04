# @jolt/protocol

TypeScript types for the messages Jolt exchanges with the harness (`src/protocol.ts`, from `crates/jolt-core/src/protocol.rs`) and with the desktop app's frontend (`src/ipc.ts`, from `crates/jolt-core/src/session.rs` and the runtime types). Both files are **generated** by [ts-rs](https://github.com/Aleph-Alpha/ts-rs) whenever `cargo test -p jolt-core` runs. Never edit them by hand: change the Rust types, run the tests, and commit both.

`pnpm verify` fails (row `contracts: generated types up to date`) if a committed file differs from what the Rust types produce.

Protocol reference: [docs/reference/protocol.md](../../docs/reference/protocol.md).

The TypeDoc build (`pnpm --filter @jolt/protocol docs`, row `docs: typedoc`) fails on any undocumented export. Member-level kinds are not in `requiredToBeDocumented` because ts-rs does not document the discriminant fields (`type`, `kind`) it generates inside unions; every real field carries its Rust doc comment.
