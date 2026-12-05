# Newcomer tests

BUILD_BRIEF section 7: for each of the five extension guides, a fresh subagent on the smallest model, in a scratch worktree, is given only the guide and the repository and asked to add a trivial new instance. A guide passes when the subagent finishes without hints and `pnpm verify` is green. When a guide stumbles, the guide or the code is fixed, never the test. The scratch work is then discarded.

## Run of 2026-12-05 (milestone M6)

Every worker was a Claude subagent on `haiku` (the smallest model), with no context beyond its card's instruction, the guide's path and four environment notes: put cargo on `PATH`, `node_modules` is installed, do not run `pnpm verify` (one at a time on this machine; the orchestrator runs it), and do not commit. No worker asked for or got a hint. `pnpm verify` was run by the orchestrator in each worktree after the worker finished.

| Card  | Guide                                                 | Task                                                   | Files the worker changed                                                                                      | `pnpm verify` in the worktree                                                      | Result |
| ----- | ----------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------ |
| T-025 | [runtime adapter](../how-to/add-a-runtime-adapter.md) | An LLRT adapter (`llrt`), not installed on the machine | new `runtimes/llrt.rs`; `runtimes/mod.rs`, `strings.ts`, `run-runtime-tests.mjs`, `verify.mjs`                | PASS: 31 checks, 29 passed, 2 skipped (LLRT not installed; desktop smoke on macOS) | pass   |
| T-026 | [output viewer](../how-to/add-an-output-viewer.md)    | A `hex` viewer for whole numbers                       | new `viewers/Hex.tsx`; `registry.ts`, `strings.ts`, `viewers.test.tsx` (3 tests added, 1 expectation updated) | PASS: 30 checks, 29 passed, 1 skipped (desktop smoke)                              | pass   |
| T-027 | [theme](../how-to/add-a-theme.md)                     | A built-in "Solarized Dark" theme                      | new `theme/solarized-dark.json`; `theme.ts`                                                                   | PASS: 30 checks, 29 passed, 1 skipped (desktop smoke)                              | pass   |
| T-028 | [setting](../how-to/add-a-setting.md)                 | `editor.highlightActiveLine`, on by default            | `settings/registry.ts`, `strings.ts`, `editor/settings.ts`, `editor/extensions.ts`, regenerated `settings.md` | PASS: 30 checks, 29 passed, 1 skipped (desktop smoke)                              | pass   |
| T-029 | [command](../how-to/add-a-command.md)                 | "Go to first line" (`edit.firstLine`) in the Edit menu | `commands/registry.ts`, `strings.ts`                                                                          | PASS: 30 checks, 29 passed, 1 skipped (desktop smoke)                              | pass   |

Bases: T-025 to T-027 started from `e84247e`. Their first verify (T-027's) failed one row, `format: js/ts/json`, on two Markdown files the orchestrator had committed before the run, not on anything a worker wrote (Biome formats Markdown, and the files had not been through it). The orchestrator fixed those files on the milestone branch (`459d1aa`, `82f320d`, which touch only docs and `biome.json`), fast-forwarded the three worktrees to `82f320d`, and ran verify again: green. T-028 and T-029 started from `82f320d`.

### What the workers found, and what changed

Each worker reported where its guide was unclear. Every point was checked against the code; these changed the guides (`82f320d` and the M6 docs commit):

- **Runtime adapter.** Both files of the conformance step named in the step itself; the package-manager fallback for a runtime without one (`PackageFolder::command`); the CLI text is user-facing (a worker thought `--runtime llrt` would be refused; it is not, the CLI uses `registry()`, and the guide now says so); a new conformance row says SKIPPED without the runtime.
- **Output viewer.** The example put `aria-label` on a `<p>`, which the lint check refuses; it is gone, and the guide says where `label` belongs. Number previews arrive as text. A viewer for common values changes existing expectations, with the example. `pnpm format` needs cargo on `PATH`. A viewer that shows no words needs no string.
- **Theme.** Naming a two-word theme (file `solarized-dark.json`, key `solarizedDark`), the `as Theme` cast, and that `accent` is also checked as text at 4.5:1 on `ground` (the worker's first try failed exactly there, and the test message led it to the fix).
- **Setting.** An editor feature that is always on (`highlightActiveLine()`) has to move from `extensions.ts` into `settingsExtensions`; how to test an editor setting; `pnpm verify` runs the reference test too.
- **Command.** An editor command's pattern (the `view` null guard copied from `code.format`, focus back to the editor), that the menu and palette need no other wiring, and that the shortcuts reference lists only commands with keys.

The workers' code was not merged: it was scratch work, discarded with its worktree and branch.
