# Run protocol reference

How Jolt talks to the harness running inside Node.js, Bun or Deno. Version **2**.

The types are defined once in Rust, in [`crates/jolt-core/src/protocol.rs`](../../crates/jolt-core/src/protocol.rs), and generated for TypeScript into [`packages/protocol/src/protocol.ts`](../../packages/protocol/src/protocol.ts). This page explains how they are used; the code is the authority on field names. Why it is framed this way: [ADR 0007](../adr/0007-protocol-framing.md).

## The two channels

| Direction      | Channel             | Format                                    |
| -------------- | ------------------- | ----------------------------------------- |
| Jolt → harness | the runner's stdin  | one JSON object per line (`Command`)      |
| harness → Jolt | the runner's stdout | one framed JSON object per line (`Event`) |

Anything on stdout that is not a frame, and everything on stderr, is the user's own output. Jolt shows it in the console as an `output` event.

## Framing

Each runner process gets a fresh nonce: 32 lowercase hex characters, passed in the environment variable `JOLT_FRAME_NONCE`. The harness reads it and deletes it before any user code loads.

An event line is:

```text
<RS><nonce><RS><json>\n
```

`<RS>` is the ASCII record separator, byte `0x1E`. Example, with the nonce `0123456789abcdef0123456789abcdef` and `␞` standing for `0x1E`:

```text
␞0123456789abcdef0123456789abcdef␞{"type":"runStarted","runId":1}
```

Jolt reads stdout line by line:

- A line without the marker is user output.
- A line with the marker is split at it: text before the marker is user output (the user wrote something without a newline), and the JSON after it is one event.

User code that prints JSON shaped like an event, the `0x1E` byte, or a made-up nonce is shown as text. The nonce prevents accidents, not attacks: user code runs with your own permissions anyway.

## Lifecycle of one run

1. Jolt starts a runner: `node harness.mjs` (or the Bun or Deno equivalent) with `JOLT_FRAME_NONCE` set. The harness sends `ready`. Runners are started ahead of time so a run does not wait for the runtime to boot.
2. Jolt writes the instrumented module to a temporary file and sends a `run` command.
3. The harness sends `runStarted`, imports the module, and streams `value`, `console` and `error` events while it runs.
4. When the module has finished evaluating, including top-level `await`, the harness sends `finished`. Promises that settle later, timers and late console output can still send events after it.
5. The process stays alive so the UI can ask for more of a truncated value (`expand` → `expanded`), and so timers can keep reporting. Each runner runs **one** module; the next run uses a fresh runner, so no state leaks between runs.
6. Jolt kills the process when a newer run starts, when the user presses Stop, on timeout, on output flood, or when the tab closes. It then sends `stopped` with the reason.

Every event carries `runId`. The UI drops events whose `runId` is not the current run of that tab, so a late result from an old run never renders.

### Benchmark runs

A benchmark (ADR 0025) is a run whose module is not instrumented: types are stripped and imports resolved, but no `__jolt.v` or `__jolt.log` calls are added. The app appends one call to the tab's code:

```js
;__jolt.v(N, 1, __jolt.bench([() => {
<selection>
}, …]), true);
```

`__jolt.bench(cases)` (`packages/harness/bench.mjs`) times each case after a warm-up and returns JSON text. It holds one entry per case, in order: either `{ "hz", "rme", "samples" }` or `{ "error" }`.

- `hz` is operations per second.
- `rme` is the relative margin of error in percent, at 95% confidence.
- `samples` is how many batches were timed.
- `error` is `"async"` for a case that returns a promise; otherwise it is the error's name and message.

The text arrives as an ordinary `value` event for line `N`.

## Commands

### `run`

```json
{
  "type": "run",
  "runId": 1,
  "modulePath": "/tmp/jolt-runs-123/run-1.mjs",
  "baseDir": "/Users/me/scratch",
  "filename": "scratch.ts",
  "loopCap": 100
}
```

`baseDir` is what `require`, `__filename` and `__dirname` resolve against. `loopCap` is how many values a single line may report in one run (loops) before further values are only counted.

### `expand`

```json
{ "type": "expand", "runId": 1, "handle": 4 }
```

## Events

| `type`       | Sent by                              | Meaning                                                                                                                                                |
| ------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ready`      | harness                              | Loaded; carries `protocol`, `runtime`, `version`.                                                                                                      |
| `runStarted` | harness                              | The run command was accepted.                                                                                                                          |
| `value`      | harness                              | A reported value with its original `line`, `column` and loop `iteration`. `explicit` is true for magic-comment lines and logpoints.                    |
| `console`    | harness                              | A `console.*` call (or a write to `process.stdout`/`stderr`), with `method`, `line` when known, and `args`.                                            |
| `error`      | harness, positions completed by Jolt | An exception. The harness sends the runtime's stack text; Jolt maps frames in the run's module back to the user's lines and fills `line` and `column`. |
| `expanded`   | harness                              | Reply to `expand`.                                                                                                                                     |
| `finished`   | harness                              | The module finished; `durationMs` and `capped` lines.                                                                                                  |
| `output`     | Jolt                                 | Raw text the user's code wrote to stdout or stderr outside the harness.                                                                                |
| `stopped`    | Jolt                                 | The process was stopped: `user`, `timeout`, `flood` or `crashed`.                                                                                      |

Example `value` event:

```json
{
  "type": "value",
  "runId": 1,
  "line": 3,
  "column": 1,
  "iteration": 0,
  "explicit": false,
  "value": { "kind": "number", "value": "42" }
}
```

## Value previews

Values are serialized in the harness as a `Preview`, tagged by `kind`. Serialization is depth-limited, cycle-safe and size-capped:

- Numbers and BigInts are strings, so `NaN`, `Infinity`, `-0` and large integers survive JSON.
- Long strings are cut short; `length` keeps the full length. All the values in one event (for example every argument of one `console.log`) share one budget of 2,000 values and 100,000 characters, so an event always fits within the supervisor's 1 MiB line limit.
- Arrays, objects, maps and sets show their first items. When items were left out, the preview has a `handle`; a container beyond the depth limit becomes `{"kind":"truncated","summary":"Object","handle":7}`.
- A value that refers back to one being printed becomes `{"kind":"circular"}`.
- Getters are not called; they show as `{"kind":"getter"}`.
- A reported promise is sent as `pending` at once, then sent again with the same `line`, `column` and `iteration` when it settles; the later value replaces the earlier one. A promise nested inside another value shows as `pending`, because JavaScript cannot read a promise's state synchronously.
- A `fetch` response is `{"kind":"response"}` with `status`, `statusText`, `url`, `headers` (name and value pairs) and a `body` (ADR 0024). A response a line reports is sent with `{"state":"reading"}` at once, then again, under the same line and iteration, once a copy of its body has been read. The second send carries `{"state":"text","value":…,"length":…,"complete":…}`, or `{"state":"notRead","reason":…}` for binary content or a body the code read first. At most 1 MiB is read, and `complete` is false when there was more. The code can still read the original body. A response inside another value is not read.

```json
{
  "kind": "object",
  "constructor": "Point",
  "entries": [
    { "key": "x", "value": { "kind": "number", "value": "1" } },
    { "key": "self", "value": { "kind": "circular" } }
  ],
  "handle": null
}
```

```json
{
  "kind": "response",
  "status": 200,
  "statusText": "OK",
  "url": "https://example.com/todos/1",
  "headers": [["content-type", "application/json"]],
  "body": { "state": "text", "value": "{\"id\":1}", "length": 8, "complete": true }
}
```

## Versioning

`ready.protocol` must equal Jolt's `PROTOCOL_VERSION`. Version 2 (M4) added the `response` preview. Adding an optional field or a new event type that old readers can ignore is not a version change; renaming or removing a field, or changing a meaning, bumps the version and is noted in `CHANGELOG.md`. Package installs do not use this protocol: the desktop app runs them through its own commands ([IPC reference](ipc.md)). Type-diagnostics messages (BUILD_BRIEF section 6.3) would be added with type checking, which is on the [roadmap](../ROADMAP.md).
