# Performance

Jolt's speed and size budgets, how each is measured, and the latest numbers. A budget is never raised to make a check pass: a miss is reported with the measured number and its cause (BUILD_BRIEF section 0, rule 5).

## Gating budgets

`pnpm verify --full` fails when one of these is missed (`scripts/check-budgets.mjs`, BUILD_BRIEF section 3.4). The latest numbers are under [Latest measurement](#latest-measurement).

| Budget                                                                       | Limit                          | How it is measured                                                                                                                                                    |
| ---------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Installer for the host platform                                              | 15 MB target, 25 MB hard limit | Size of the installer the release build makes (`target/release/bundle/`): the `.dmg` on macOS, `.msi` and `.exe` on Windows, `.AppImage`, `.deb` and `.rpm` on Linux. |
| JavaScript loaded at start-up, uncompressed                                  | 1.5 MB                         | The entry chunk and its static imports, from Vite's build manifest. Vim keys, the native menu and the browser-preview recordings load only when needed.               |
| Transform of the 200-line reference snippet (parse, strip types, instrument) | p95 of 5 ms                    | 2,000 runs of `crates/jolt-transform`'s budget example, release build. Criterion benchmarks: `cargo bench -p jolt-transform`.                                         |

To check the budgets alone:

```sh
pnpm --filter desktop build:release
node scripts/check-budgets.mjs
```

## Latest measurement

`scripts/measure.mjs` measures the release build and writes the table below, and `docs/measurements.json`, which the website's landing page reads (Table 2) and the README copies. It reuses the budget script for the first three rows. For the rest it launches the app five times in measurement mode, each time with a fresh data folder (ADR 0028):

- **Cold start** runs from launching the app to the editor having focus and taking input. The first launch after a build is slower, because the disk cache is cold, so all five are listed.
- **First result** runs from launch to the welcome snippet's first result on screen. It includes finding a runtime and starting it.
- **Idle memory** is resident memory, five seconds after the first result. It adds up the app, its webview (WebKit's processes on macOS) and two Node.js processes: the finished run, kept alive so the inspector can expand values, and the warm spare for the next run (ADR 0013). Memory shared between processes is counted in each one, as task managers show it.
- **Keystroke to result** runs from an edit to the new result in the results column, 30 edits per launch, on a three-line snippet. Live mode waits 300 ms after typing by default before it runs, and that pause is part of the time. The rest is the engine and the window.

To measure again:

```sh
pnpm --filter desktop build:release
node scripts/measure.mjs --write
```

<!-- measure:start -->
Measured on 2026-12-05 from commit `4086ba2`: Apple M4, 16 GB, macOS 27.0.1 (arm64), Node.js 26.9.0. Produced by `node scripts/measure.mjs --write`; the same numbers are in `docs/measurements.json`.

| Measure                                     | Result                                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| Installer                                   | 7.4 MB (`dmg/Jolt_0.1.0_aarch64.dmg`)                                             |
| JavaScript loaded at start-up, uncompressed | 0.78 MB                                                                           |
| Transform p95, 200-line reference snippet   | 0.127 ms over 2000 runs                                                           |
| Cold start to an interactive window         | 357 ms median of 5 launches (1114, 363, 347, 357, 346 ms)                         |
| Start to the first result on screen         | 480 ms median                                                                     |
| Idle memory, resident                       | 304.6 MB (app 104.3 MB, webview 104.2 MB, Node.js runners 96.2 MB)                |
| Keystroke to result, live mode              | 349 ms median, 350 ms p95 over 150 edits, including the 300 ms pause after typing |
<!-- measure:end -->

## Why it is fast and small

- **Nothing bundled.** No runtime and no browser engine in the installer ([why](architecture/no-bundled-runtime.md)).
- **Rust on the hot path.** Parsing, type stripping and instrumentation run in Rust with Oxc (ADR 0003), well under a millisecond for a typical scratch file.
- **A warm runner.** The next run's process is started ahead of time, so a run never waits for Node.js, Bun or Deno to start (ADR 0013).
- **A small window.** CodeMirror rather than Monaco, a few small stores rather than a state library (ADR 0004), CSS modules (ADR 0005), and the rarely used parts (Vim keys, the menu builder) loaded only when needed.
