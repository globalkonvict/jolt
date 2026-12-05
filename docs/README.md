# Jolt documentation

The docs are arranged the [Diátaxis](https://diataxis.fr) way: a tutorial to learn, how-to guides to get a job done, references to look things up, and explanations to understand. Documentation for people who use Jolt lives on the website, written in `apps/website/src/content/docs`; this folder is for people who change Jolt.

## Start here

- [Your first change in 30 minutes](tutorials/first-change.md): install, change, test and commit, step by step.
- [CONTRIBUTING.md](../CONTRIBUTING.md): what you need, the three commands, and how a change gets merged.
- [AGENTS.md](../AGENTS.md): the code rules, for people and AI agents alike.

## How-to guides

Extend Jolt:

- [Add a runtime adapter](how-to/add-a-runtime-adapter.md)
- [Add an output viewer](how-to/add-an-output-viewer.md)
- [Add a theme](how-to/add-a-theme.md)
- [Add a setting](how-to/add-a-setting.md), and [a setting the engine needs](how-to/add-a-setting-end-to-end.md)
- [Add a command](how-to/add-a-command.md)

Look after Jolt:

- [Debug Jolt](how-to/debug.md)
- [Update dependencies](how-to/update-dependencies.md)
- [Cut a release](how-to/cut-a-release.md)
- [Deploy the website](how-to/deploy-website.md)

## Reference

- [Settings](reference/settings.md) (generated)
- [Keyboard shortcuts](reference/shortcuts.md) (generated)
- [Theme tokens](reference/theme-tokens.md) (generated)
- [The `jolt` command line](reference/cli.md)
- [The run protocol](reference/protocol.md): events and commands between Jolt and the harness
- [IPC commands](reference/ipc.md): what the window can ask the Rust side to do
- [Continuous integration](reference/ci.md)
- API reference, built from the code comments: `cargo doc --workspace --no-deps --open` for the Rust crates; `pnpm -r run docs` for the TypeScript, written to `target/docs/`

## Explanation

- [Architecture](architecture/ARCHITECTURE.md): the parts, one run from keystroke to result, and the processes
- [Security model](architecture/security.md)
- [Why Jolt bundles no runtime](architecture/no-bundled-runtime.md)
- [Platform webview differences](architecture/webview-differences.md)
- [Glossary](architecture/glossary.md)
- [Architecture decision records](adr/README.md): why things are the way they are

## Project

- [ROADMAP.md](ROADMAP.md): what is planned and what was set aside, with reasons
- [STACK.md](STACK.md): the tools and dependencies, with versions
- [PERFORMANCE.md](PERFORMANCE.md): budgets and measured numbers (written by `scripts/measure.mjs`, also in [measurements.json](measurements.json))
- [SUPPORT_MATRIX.md](SUPPORT_MATRIX.md): operating systems and runtimes
- [HANDOFF.md](HANDOFF.md): assumptions made, and the steps only the owner can take
- [FINAL_REPORT.md](FINAL_REPORT.md): the end-of-build report: milestones, the last full check, measured numbers, the feature matrix, delegation, known issues
- [NAMING.md](NAMING.md): the working name and alternatives
- [screenshots/](screenshots/README.md): the app in both themes and three sizes
- AI-assisted build records: [delegation log](ai/DELEGATION_LOG.md), [models](ai/MODELS.md), [newcomer tests](ai/NEWCOMER_TESTS.md), [consistency read](ai/CONSISTENCY_READ.md), [M8 review](ai/REVIEW_M8.md) and the task cards in `ai/tasks/`
