# Contributing to Jolt

Thank you for helping. This page gets you from a fresh clone to a change that is ready to merge. Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

New here? Start with the tutorial [Your first change in 30 minutes](docs/tutorials/first-change.md). It walks through all of this once, with the output you should see.

## What you need

| Tool                                                                   | Version                                                                      | Why                                          |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------- |
| [Rust](https://rustup.rs) (through rustup)                             | pinned in `rust-toolchain.toml`, installed for you on first use              | The engine and the desktop shell             |
| [Node.js](https://nodejs.org)                                          | 22.12 or newer                                                               | The build tools, and a runtime for your code |
| [pnpm](https://pnpm.io)                                                | the version in `package.json` (`packageManager`); `corepack enable` picks it | Installs and runs everything                 |
| [Tauri's system prerequisites](https://tauri.app/start/prerequisites/) | for your OS                                                                  | Building the desktop app                     |
| cargo-deny, cargo-llvm-cov, actionlint                                 | see `docs/STACK.md`                                                          | Three of the checks in `pnpm verify`         |

Bun and Deno are optional. With them installed, `pnpm verify` also runs the conformance tests on them; without them, those rows say SKIPPED.

## The three commands

```sh
pnpm install   # installs every package and the git commit-message hook
pnpm dev       # builds and opens the desktop app (the first build takes a few minutes)
pnpm verify    # runs every check; the last line is VERIFY: PASS or VERIFY: FAIL
```

`pnpm dev:web` runs the window alone in your browser at <http://localhost:1420>, replaying recorded runs. It is the fastest way to work on the interface ([debugging guide](docs/how-to/debug.md)).

`pnpm --filter website run dev` serves the website at <http://localhost:4321>; its pages are in `apps/website` ([deploying it](docs/how-to/deploy-website.md)).

`pnpm verify` prints a table with one row per check. When a row says FAIL, its full output is in `target/verify/<check>.log`. If `cargo` is not found, run `. "$HOME/.cargo/env"` first, or add that line to your shell profile.

## Making a change

1. **Make a branch** from `main`. One branch per change.
2. **Keep the change small and focused.** A bug fix and a refactor are two changes.
3. **Follow the code rules** in [AGENTS.md](AGENTS.md#code-rules). They were written for AI agents and apply to people just the same: the smallest correct solution, a header at the top of every source file, comments that say why, UI text only in `apps/desktop/src/strings.ts`, no telemetry.
4. **Add or update tests.** A bug fix comes with a test that fails without the fix. Never weaken, skip or delete a test, lint rule or budget to get to green.
5. **Update the docs** your change affects. Generated references are rebuilt for you: run `pnpm reference` in `apps/desktop` after changing settings or commands.
6. **Run `pnpm verify`** and get `VERIFY: PASS`.
7. **Commit** with a [Conventional Commit](https://www.conventionalcommits.org) message: `type(scope): summary`, for example `fix(desktop): keep focus after Remove`. The types are build, chore, ci, docs, feat, fix, perf, refactor, revert, style and test. The commit-message hook checks this when you commit.

A significant decision (a new dependency, a new process, a change to the protocol or the security model) gets an ADR in `docs/adr/`, written from [the template](docs/adr/0000-template.md). Read the ADRs for the area you change, and do not reverse one without a new ADR that says so.

## Extending Jolt

Five parts of Jolt are built to be extended, each with a one-page guide:

- [a runtime](docs/how-to/add-a-runtime-adapter.md) (Rust);
- [an output viewer](docs/how-to/add-an-output-viewer.md) (React);
- [a theme](docs/how-to/add-a-theme.md) (JSON);
- [a setting](docs/how-to/add-a-setting.md), or [one the engine needs](docs/how-to/add-a-setting-end-to-end.md);
- [a command](docs/how-to/add-a-command.md).

[docs/README.md](docs/README.md) lists everything else: the architecture, the references and the decisions.

## Reporting bugs and asking for features

Use the issue templates. A good bug report says what you did, what you expected, what happened, your operating system, and the runtime and its version.

Report a security problem privately instead, as [SECURITY.md](SECURITY.md) explains.

## Licence

By contributing, you agree that your contribution is licensed under the [MIT licence](LICENSE), like the rest of the project.
