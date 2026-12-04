---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0024: Runtime compare, output viewers, fetch responses and Deno permissions

## Context and Problem Statement

M4 (BUILD_BRIEF sections 3.3 and 15) adds four MUST features:

- run one tab on two or three runtimes side by side, with differing results shown clearly;
- rich viewers: a table for arrays of objects, a JSON tree, and an HTTP response viewer (status, headers, body) for `fetch` results;
- full support for `console.table`, `console.group`, `console.time`, `console.count` and `console.assert`;
- Deno's permission flags as toggles.

Section 7 also makes "output viewer" an extension point: a React component registered against a value kind. What has to change in the contracts (Rust types, the protocol, the frontend) before the features are built?

## Decision Drivers

- The engine stays one runner per key; compare must not need a second engine.
- Showing a value must never change what the user's code sees (section 6.3: previews never run user code), including a response body that can be read only once.
- Permissions stay open by default (ADR 0013); a toggle only takes something away.
- One way to add a viewer, small enough for the section 7 newcomer test.

## Considered Options

For compare:

- runs keyed by tab and runtime in the existing session (no Rust change);
- a `compare` command in the session that starts several runners itself.

For response bodies:

- read a clone of the body after the value is sent, and send the value again (the way promises already work);
- read the body before sending the value;
- never read the body.

## Decision Outcome

**Runtime compare: runs keyed by tab and runtime.** The session already keys runners by an opaque string. A comparing tab adds one or two runtimes (`Tab.compare`, a list of runtime paths, saved with the session). Each run of the tab also runs it under the key `<tab id>@<runtime path>`, with the same code, folder, environment, logpoints and permissions. Stop stops every key; closing the tab or ending the comparison closes the extra runners. Lines are compared by their latest previews with handles removed, so two runs that print the same value match. Errors compare by name and message. The tab's own runtime keeps the console and the inspector; the results column shows one column per runtime and marks the lines that differ.

**Responses: `Preview::Response`, sent twice.** A new preview kind carries status, status text, URL and headers. The body is a `ResponseBody`, which takes one of three states:

- `reading`;
- `text` (cut to 10,000 characters; at most 1 MiB is read, and `complete` says whether that was all);
- `notRead`, with a reason (binary content, the code read it first, or it is inside another value).

The harness sends a response that a line reports at once, then reads a `clone()` of it, and sends it again under the same line and iteration. The UI already replaces a line's value on a second send, as for promises. The copy is cancelled when the cap is reached, and that cancel is never awaited: a cancelled branch of a tee settles only once the other branch is cancelled too. Responses nested in other values are not read. This is a new preview kind, so the protocol goes to **version 2**.

**Deno permissions: a `Permissions` struct in `RunSpec`.** Eight toggles (read, write, net, env, run, sys, ffi, import) are settings in the Runtimes section, all on by default. The runtime adapter's `run_command` takes a `Grant`: the toggles plus the folders Jolt must read to run the code at all. Those folders are the package folder, which holds the run folder, and the project folder in project mode. Effects:

- everything on still gives `--allow-all`;
- otherwise the adapter builds `--allow-*` flags, and with read off it grants `--allow-read` only for those folders;
- with env off it grants only the framing nonce's variable;
- `--no-prompt` stays, so a refused action fails with Deno's `NotCapable` error and never waits for an answer;
- the grant is part of a runner's launch, so changing a toggle replaces the warm runner;
- Node.js and Bun ignore the grant.

The harness's parent check now treats only `ESRCH` as "parent gone". With run off, Deno refuses the signal probe itself, and the runner used to stop itself after 250 ms.

**Output viewers: a registry in the frontend.** `apps/desktop/src/viewers/registry.ts` lists viewers. Each has an id, a title in `strings.ts`, an `applies(preview)` test and a React component. The inspector offers every viewer that applies, the first one chosen. The tree is last and applies to everything. The built-in viewers:

- table: arrays of objects or arrays; also `console.table`, honouring its column list;
- JSON: strings whose text parses as a JSON object or array, and JSON response bodies;
- response: status, headers and body.

Viewers are small, so they load with the inspector. A heavy future viewer is loaded with `React.lazy` to stay inside the 1.5 MB start-up budget (section 3.4).

**Console API.** The harness already turns `count`, `countReset`, `time`, `timeLog`, `timeEnd` and `assert` into ordinary log, warn and error lines (M1). The frontend adds:

- `table`, rendered with the table viewer;
- `group`, `groupCollapsed` and `groupEnd`, tracked as a nesting depth per run in `run.ts`. A group's header is a disclosure row, and `groupCollapsed` starts closed.

### Consequences

- Good: compare reuses the session, the run loop and stale-event rules unchanged; no new IPC command.
- Good: a response's body is shown without taking it from the code, and the code's own `await res.text()` still works (tested on all three runtimes).
- Bad: a compared tab runs two or three processes on every pause in typing. Live mode accepts that; a slow tab can switch to manual mode.
- Bad: Deno separates `--allow-read` items with commas, so a folder whose path contains a comma is cut in two. This is noted as a shortcut in `runtimes/deno.rs`.
- Neutral: a project folder stays readable with read off, because the code is built from it.

## More Information

- ADR 0013 (permissions open by default), ADR 0007 (framing nonce), ADR 0016 (parent check).
- Tests:
  - `deno_runs_with_permissions_taken_away_and_its_runner_survives` (`crates/jolt-core/tests/session.rs`);
  - `fetch_responses_show_status_headers_and_a_body_read_from_a_copy` (`crates/jolt-core/tests/conformance.rs`);
  - the flag tests in `runtimes/deno.rs`.
