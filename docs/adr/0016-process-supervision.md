---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0016: Supervise runners with process-wrap, process groups and Job objects

## Context and Problem Statement

User code can loop forever, flood its output, start child processes of its own, or crash. A runaway `while (true)` must leave Jolt responsive and recover well under a second after the timeout fires, and closing a tab or quitting must leave no orphan processes on Linux, macOS or Windows (BUILD_BRIEF section 6.4). Rust's standard library kills only the direct child, and cannot create process groups or Windows Job objects without `unsafe` code, which needs an ADR (section 9.2).

## Decision Drivers

- No `unsafe` code in Jolt.
- Kill the whole tree the user's code started, on all three operating systems.
- Small, maintained dependencies only.

## Considered Options

- `process-wrap` (the maintained successor of `command-group`, from the watchexec project)
- `command-group`
- Our own `unsafe` calls (`setpgid`, `killpg`, `CreateJobObjectW`)

## Decision Outcome

Chosen option: "`process-wrap`", with its `std` front end and the `process-group`, `job-object` and `kill-on-drop` wrappers only. It is MIT or Apache-2.0, has no `unsafe` in our code, and is maintained.

Supervision rules (`crates/jolt-core/src/supervisor.rs`):

1. Every runner starts as the leader of a new process group (Linux, macOS) or inside a new Job object (Windows), wrapped with kill-on-drop. Stopping a run kills the whole group or job, so grandchildren die too. On Windows the Job object is created with kill-on-close, so the tree also dies if Jolt itself is killed.
2. Two reader threads move stdout lines and stderr chunks into one channel; the supervisor's loop waits on that channel with a deadline, so a runner that blocks its own event loop never blocks Jolt.
3. **Timeout:** a wall-clock limit from the `run` command to `finished` (default 5,000 ms, configurable). When it passes, the group is killed and a `stopped` event with reason `timeout` is sent.
4. **Flood limit:** bytes read from the runner's stdout and stderr in any one-second window (default 4 MiB, configurable). Above it, the group is killed and a `stopped` event with reason `flood` is sent.
5. **Crash:** if the runner exits before `finished`, a `stopped` event with reason `crashed` and the exit code is sent.
6. **Parent death on Linux and macOS:** the harness checks every 250 ms whether its parent process changed; if Jolt died, it kills its own process group. Known limit: a runner whose user code is stuck in a synchronous loop at the moment Jolt is killed with `SIGKILL` keeps running until that loop ends, because its event loop never gets to check. Normal exits, tab closes, Stop, timeouts and Ctrl+C in the CLI are not affected.
7. **Ctrl+C in the CLI:** runners lead their own process group, so the terminal's Ctrl+C does not reach them. The CLI handles `SIGINT`, `SIGTERM` and `SIGHUP` (and Ctrl+C on Windows) with the `ctrlc` crate, kills the runner's group and exits with code 130.

### Consequences

- Good, because one kill call cleans up everything the user's code started.
- Good, because Jolt stays responsive whatever the user's code does.
- Bad, because two dependencies (`process-wrap`, and `ctrlc` in the CLI only) and their platform crates (`nix`, `windows-sys`) are added to the build.
- Bad, because of the parent-death limit in rule 6. Recorded in `docs/HANDOFF.md`.
- Bad, because the timeout ends at `finished`. A timer that spins after the run finished (`setTimeout(() => { while (true) {} })`) is not stopped by it. The next run, an edit in live mode, or closing the tab ends it. Recorded in `docs/ROADMAP.md` (found by the M2 Ponytail review).

### Confirmation

Integration tests in `crates/jolt-core/tests/supervision.rs`: a `while (true)` run stops with reason `timeout` and the next run starts within one second; a run that spawns a grandchild leaves no process behind after Stop and after the supervisor is dropped; a flood is stopped; a parent killed with `SIGKILL` while its runner is idle leaves no runner behind (Linux and macOS).

## Pros and Cons of the Options

### `command-group`

- Good, because the same authors and the same behaviour.
- Bad, because it is superseded by `process-wrap` and receives no new work.

### Our own `unsafe` calls

- Good, because no dependency.
- Bad, because `unsafe` code on three platforms, for exactly what `process-wrap` already does and tests.
