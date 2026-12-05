---
status: accepted
date: 2026-12-05
decision-makers: orchestrator
---

# 0028: Measure start-up, memory and typing latency inside the release app

## Context and Problem Statement

BUILD_BRIEF section 3.4 asks `scripts/measure` to report three numbers from the release build: cold start to an interactive window, idle memory, and keystroke-to-result latency with a warm runner. Section 16 adds installer size, frontend bundle size and transform p95. The first three need the real app running real code in a real runtime. On macOS, the build machine, nothing outside the app can drive its window: Tauri has no WebDriver there (ADR 0019), and driving the window through accessibility needs a permission only the owner can grant. Browser-preview mode replays recordings, so its timings would mean nothing.

## Decision Drivers

- The numbers must come from the release build and a real runtime, not a stand-in.
- Measuring must never touch the owner's real session, settings or packages.
- The normal app must not change: no extra start-up work, no new IPC contract, no network.
- One copy of each measurement. The budget check and the measure script must not disagree.

## Considered Options

- A measurement mode in the app, switched on by an environment variable
- Drive the window from outside (WebDriver, accessibility, or the Safari Web Inspector)
- Time the engine alone from Rust, without the window

## Decision Outcome

Chosen option: "a measurement mode in the app", because it is the only one that times what a person sees on the build machine.

- **Switch:** `JOLT_MEASURE=<folder>`. The release app then uses that folder as its data folder, so the first launch is a fresh install and nothing of the owner's is read or written. Without the variable, the app behaves exactly as before. The Rust side adds two commands, `measuring` and `measure_report`. `measure_report` refuses to run unless the variable is set.
- **Inside the window:** `apps/desktop/src/measure.ts` loads only when `measuring` says yes. It notes the moment the editor is focused and accepts input ("interactive") and the moment the welcome snippet's first result shows. Then it waits for the app to go idle and says so, so the script can read memory. It then replaces the code with a three-line snippet and types into it 30 times, each time timing from the edit to the new result in the results column. Live mode's pause (300 ms by default) is part of that time and is reported separately. Each timing goes to stdout as one JSON line, and the app exits when it is done.
- **Outside the window:** `scripts/measure.mjs` launches the release app five times, each with a fresh folder. It works out cold start from its own clock at launch to the app's "interactive" time. At "idle" it adds up the resident memory of the app, its webview processes and its warm runner. It reuses `scripts/check-budgets.mjs` for installer size, start-up JavaScript and transform p95. With `--write` it saves `docs/measurements.json`, which `docs/PERFORMANCE.md` and the website read, labelled with machine, date and commit.

### Consequences

- Good, because every reported number is taken from the release build, with a real runtime, on the machine named beside it.
- Good, because the user's data is never involved, and the normal app pays one IPC call at start-up and nothing else.
- Bad, because the app carries about 100 lines that only measurement uses.
- Neutral, because "interactive" is defined as the editor being focused and accepting input. The first result is reported too, because it also depends on finding a runtime.
- Neutral, because memory is resident set size (RSS), which counts memory shared between processes more than once. It is what `ps` and most task managers show. On Windows the script reports memory as not measured, because the process tree is read with `ps`.

### Confirmation

`node scripts/measure.mjs --write` prints the numbers and writes `docs/measurements.json`. `scripts/test/measure.test.mjs` tests its parsing, statistics and process-tree sums. Without `JOLT_MEASURE`, `measure_report` returns an error, and a Rust unit test checks that.

## Pros and Cons of the Options

### Drive the window from outside

- Good, because the app would not change at all.
- Bad, because there is no WebDriver for Tauri on macOS (ADR 0019), and accessibility control needs a permission only the owner can grant (BUILD_BRIEF section 14).

### Time the engine alone from Rust

- Good, because it is simple and needs no window.
- Bad, because it leaves out the webview, the IPC and the render, so it is not keystroke-to-result. It could not measure start-up or the webview's memory at all.
