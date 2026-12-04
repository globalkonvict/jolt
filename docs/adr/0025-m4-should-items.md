---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0025: The SHOULD items of M4: benchmark mode, value history, type checking, browser pane, VS Code themes

## Context and Problem Statement

After its MUST features, M4 takes the SHOULD items of BUILD_BRIEF section 3.3 in order. Each is either built or moved to `docs/ROADMAP.md` with a reason. The five items are:

1. benchmark mode;
2. value history;
3. type checking;
4. browser pane;
5. VS Code theme import.

Which are built now, how, and why are the others moved?

## Decision Drivers

- Results are never wrong. For a benchmark, that means timings must not include Jolt's own instrumentation.
- Reuse the engine: one runner per key, the run loop, the stale-event rules (ADR 0024).
- Section 4.4: the main webview loads only bundled content under a strict Content Security Policy.
- Nothing is downloaded unless the user asks for it (section 0, privacy).
- What is built here must be testable on this machine (macOS) and in the browser preview.

## Considered Options

For benchmark mode:

- run the cases through the normal, instrumented run;
- compile the cases from strings with `eval` inside the instrumented module;
- a run with instrumentation switched off, with the cases appended to the tab's code as plain functions.

For VS Code themes:

- an "Import" button that converts a file and writes a Jolt theme;
- reading VS Code theme files straight from the themes folder.

## Decision Outcome

### 1. Benchmark mode: built, as an uninstrumented run

`RunSpec.instrument` and `TransformOptions.instrument` say whether a run reports its lines. Both are true everywhere except for a benchmark. With them false, the code is still type-stripped and its imports resolved, and the harness's console capture still works. Only the `__jolt.v` and `__jolt.log` calls are left out.

**Selecting and starting.** The user selects two or more pieces of code (multiple selections) and runs "Benchmark selections…". The app sends the tab's whole code, unchanged, as setup, followed by one line:

```js
;__jolt.v(N, 1, __jolt.bench([() => {
<selection 1>
}, () => {
<selection 2>
}]), true);
```

`N` is the line after the tab's last line.

**Running.** The run uses the tab's runtime, folder and environment, under its own key `<tab id>#bench`, so the tab's live results are untouched. Each case is a closure in the same module, so it sees the tab's variables, and none of it is instrumented.

**Measuring.** `__jolt.bench` (`packages/harness/bench.mjs`) measures each case in turn:

- a loop of its own per case, so one case's call site does not slow the next;
- batches of at least 20 ms;
- 100 ms of warm-up;
- about 500 ms of samples, at least 5.

It returns JSON text: per case, operations per second, the relative margin of error at 95% confidence (Student's t), and the sample count, or an error. That text is the value of line `N`, so it travels as an ordinary value event. There is no protocol change.

**Limits.** The run's timeout is the timeout setting plus 2 s per case, so a runaway case still ends.

**Showing results.** A sheet lists the selections, then the results. The fastest is marked, and a case within the error margin of the fastest is called a tie, not slower. The sheet says plainly that it is a micro-benchmark.

**Rejected options.**

- Instrumented runs would time Jolt's reporting, not the code.
- `eval` of strings cannot see TypeScript stripped, because only Rust strips types.

**Shortcuts.**

- Cases that return a promise are reported as unsupported, not timed.
- The setup runs the selected code once too, since it is the tab's own code. The sheet says so.

### 2. Value history: built, as a scrubber

The inspector already steps through a line's recorded values (M2). A range control beside the stepper now scrubs through them. It follows the same index, with the keyboard behaviour of a native slider.

### 3. Type checking: moved to the roadmap

Real diagnostics need:

- the `typescript` package (about 23 MB) downloaded into the package cache on first use;
- a second kind of long-lived process per tab, a language-service worker, with its own protocol, lifecycle, crash handling and recordings for the browser preview;
- an editable `tsconfig`.

That is a piece of work the size of M1's engine. Nothing else depends on it, because type stripping in Rust stays the execution path. It is planned as its own milestone-sized task after M8.

### 4. Browser pane: moved to the roadmap

A sandboxed frame inside the main webview runs code next to the window that holds the Tauri IPC bridge. Before it ships, two things need their own security review under section 4.4:

- proof that a frame cannot reach the bridge on WebView2, WKWebView and WebKitGTK;
- a Content Security Policy change, to allow frame sources.

Only WKWebView can be tested on this machine. The brief also asks for the engine differences between platforms to be documented, which needs all three.

### 5. VS Code theme import: built, through the themes folder

A VS Code colour theme dropped into the themes folder is converted when the folder is read:

- its `colors` map onto Jolt's colour tokens;
- its `tokenColors` scopes map onto Jolt's syntax tags;
- anything it leaves out comes from the built-in theme of its kind.

There is no import button and no new file-writing command; the existing "drop a file, reload themes" path covers it. Theme files may contain comments and trailing commas, as VS Code allows. A theme that uses `include` is said to be unsupported rather than half-applied.

### Consequences

- Good: benchmark mode adds one boolean to the run contract and one harness function. Compare, stop, close and stale-event rules apply to it unchanged.
- Good: a VS Code theme works with no new UI to learn.
- Bad: benchmark results are recorded per machine, so the browser preview replays numbers measured on the recording machine. The preview banner already says runs are recorded.
- Bad: type checking and the browser pane wait. Both are in `docs/ROADMAP.md` with these reasons.

## More Information

- ADR 0024 (runs keyed by tab and runtime), ADR 0005 (themes), ADR 0016 (timeouts).
- Tests:
  - `crates/jolt-transform/tests/instrumentation.rs` (`uninstrumented_code_is_only_stripped`);
  - `crates/jolt-core/tests/conformance.rs` (`benchmarks_measure_each_case_without_instrumentation`);
  - `packages/harness/test/bench.test.mjs`;
  - `apps/desktop/src/bench/program.test.ts`.
