# How to add a runtime adapter

A runtime adapter teaches Jolt about one JavaScript runtime (Node.js, Bun, Deno). This guide adds a made-up runtime called `Foo`, id `foo`, command `foo`. Replace those names with the real ones. Rust only: no generated types change, because a runtime id is a plain `String` in the protocol.

## 1. Write the adapter

Create `crates/jolt-core/src/runtimes/foo.rs`. Copy the shape of `bun.rs` (the shortest worked example). Every source file needs a header, and `#![deny(missing_docs)]` means every public item needs a doc comment.

```rust
//! The Foo adapter.
//!
//! Why it exists: Foo is a runtime Jolt can run code in.
//! Talks to: `detect` (version check) and the supervisor (run command).

use super::{Capabilities, Grant, KnownLocation, LocationEnv, RuntimeAdapter, Version};
use std::path::Path;
use std::process::Command;

/// Foo.
pub struct Foo;

impl RuntimeAdapter for Foo {
    fn id(&self) -> &'static str {
        "foo"
    }
    fn display_name(&self) -> &'static str {
        "Foo"
    }
    fn executable(&self) -> &'static str {
        "foo"
    }
    fn minimum_version(&self) -> Version {
        Version::new(1, 0, 0)
    }
    fn version_args(&self) -> &'static [&'static str] {
        &["--version"]
    }
    fn parse_version(&self, output: &str) -> Option<Version> {
        Version::find_in(output)
    }
    fn known_locations(&self, _env: &LocationEnv) -> Vec<KnownLocation> {
        Vec::new() // detection still searches PATH
    }
    fn run_command(&self, executable: &Path, harness: &Path, _grant: &Grant) -> Command {
        let mut cmd = Command::new(executable);
        cmd.arg(harness);
        cmd
    }
    fn capabilities(&self) -> Capabilities {
        Capabilities { permissions: false }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identity_version_and_command() {
        assert_eq!((Foo.id(), Foo.display_name()), ("foo", "Foo"));
        assert_eq!(Foo.parse_version("v1.2.3\n"), Some(Version::new(1, 2, 3)));
        let cmd = Foo.run_command(Path::new("/x/foo"), Path::new("/h.mjs"), &Grant::all());
        assert_eq!(cmd.get_args().collect::<Vec<_>>(), ["/h.mjs"]);
    }
}
```

`package_command` is optional (it defaults to `None`). The runtime must be able to run `packages/harness/harness.mjs`, which uses Node-style `process`.

## 2. Register it

In `crates/jolt-core/src/runtimes/mod.rs`, add `mod foo;` beside `mod deno;` (keep alphabetical order), then add the adapter to the list in `registry()`:

```rust
&[&node::Node, &bun::Bun, &deno::Deno, &foo::Foo]
```

Registry order is the order the UI lists runtimes. That one line is all detection needs: `detect.rs`, `jolt run --runtime foo` and the conformance tests all read `registry()`.

## 3. Name it in the desktop app

In `apps/desktop/src/strings.ts`:

- Add `foo: 'Foo'` to `RUNTIME_NAMES` (near the top).
- Add `foo: 'npm or Bun'` (what installs packages for it) to `strings.packages.managers`, after `deno:`.

A runtime without its own package manager returns `None` from `package_command`, as Deno does. Jolt then installs packages with the npm of an installed Node.js, or with Bun (`PackageFolder::command` in `crates/jolt-core/src/packages.rs`), which is what the `'npm or Bun'` label says.

## 4. Add a conformance row (optional, recommended)

`pnpm verify` runs the real-code tests once per runtime and shows `SKIPPED` if it is not installed. Two files change:

- `scripts/run-runtime-tests.mjs`: add `'foo'` to `RUNTIMES`.
- `scripts/verify.mjs`: copy the `test: conformance (deno)` entry, with `foo` in the name and the command.

On a machine without Foo, the new row says `SKIPPED`. That is expected and still ends in `VERIFY: PASS`.

## 5. Check

```sh
cargo test -p jolt-core runtimes::foo
```

It prints `test result: ok. 1 passed`. A compile error about `missing_docs` means a public item has no `///` comment.

```sh
pnpm verify
```

It prints a table ending in `VERIFY: PASS`. On `VERIFY: FAIL`, open the log named in the failing row, `target/verify/<check>.log`. If `contracts: generated types up to date` fails, run `cargo test --workspace` once and look at `git status` in `packages/protocol/`.

Not needed to pass, but worth doing:

- `crates/jolt-cli/src/text.rs` names the runtimes in the `--runtime` help and in the "not a runtime Jolt knows" message. People read these, so add Foo. (`--runtime foo` already works: the CLI looks runtimes up in `registry()`.)
- The `runtimes.preferred` options in `apps/desktop/src/settings/registry.ts`. Changing them also means running `pnpm reference` in `apps/desktop`.
- Project-file detection in `runtimes/project.rs`.
- Doc comments that list the runtime ids, which `grep -rn '"deno"' crates` finds.
