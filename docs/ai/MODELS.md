# Models for delegated work

Model slugs come from the tools themselves, never from memory (BUILD_BRIEF section 13.4). Re-run the commands below when a tool updates.

## `agy` (Gemini family)

Listed with `agy models` on 2026-12-04 (agy 1.5.24):

| Slug                       | Name                       | Tier                            |
| -------------------------- | -------------------------- | ------------------------------- |
| `gemini-4-hydrogen-low`    | Gemini 4 Hydrogen (Low)    | fast                            |
| `gemini-4-hydrogen-medium` | Gemini 4 Hydrogen (Medium) | fast, for medium-effort rows    |
| `gemini-4-hydrogen-high`   | Gemini 4 Hydrogen (High)   | strongest, for high-effort rows |
| `gemini-4-hydrogen-xhigh`  | Gemini 4 Hydrogen (XHigh)  | strongest, for whole-repo reads |

Only one Gemini model family is available to this account; the tiers differ by reasoning effort, which the slug encodes. Pass the matching `--effort` value as well so the two never disagree.

Notes from use:

- Smoke test (2026-12-04): `agy -p "Reply with exactly the word PONG…" --model gemini-4-hydrogen-low --output-format json --print-timeout 50s` with output redirected to a file finished in 10 s, exit 0, JSON `status: SUCCESS`, response `PONG`. No hang with redirected output.
- `--mode auto` is not available for this account; agy prints a warning and falls back to its default mode. Use `--mode accept-edits` or the default.
- With `--sandbox`, git commands inside a linked worktree fail (`fatal: not a git repository`), because the worktree's `.git` file points into the main repository outside the sandbox. Workers can still edit and run tools; the orchestrator re-runs acceptance commands outside the sandbox.

## Claude subagents

| Tier      | Model value for the Agent tool | Use                                                                                          |
| --------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| Strongest | `opus`                         | Transform, supervision, protocol framing, hard debugging (when not done by the orchestrator) |
| Mid-tier  | `sonnet`                       | Feature work against a merged contract, measurement spikes, fresh-eyes review                |
| Smallest  | `haiku`                        | Mechanical edits, newcomer tests                                                             |
