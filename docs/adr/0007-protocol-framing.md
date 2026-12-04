---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0007: Frame protocol messages on stdout with a per-process secret marker

## Context and Problem Statement

The harness runs inside the user's runtime and reports results to the Rust supervisor as newline-delimited JSON events (BUILD_BRIEF section 6.3). User code also writes to stdout and stderr, sometimes without going through `console`, for example native writes or child processes that inherit stdout. Those writes must never corrupt the protocol, on Node, Bun and Deno, on Linux, macOS and Windows.

## Decision Drivers

- Works identically on all three runtimes and all three operating systems.
- No `unsafe` Rust and no extra permissions for user code (Deno permission toggles stay meaningful).
- Simple enough to explain in a page and to test directly.

## Considered Options

- Marked lines on stdout: each event is one line starting with a secret per-process marker
- A dedicated file descriptor (fd 3) for events
- A local socket or TCP connection from the harness to the supervisor
- Plain NDJSON on stdout, relying on the harness intercepting every user write
- Length-prefixed binary frames on stdout

## Decision Outcome

Chosen option: "Marked lines on stdout", because it needs nothing beyond the standard streams every runtime has, and it stays correct even when user output bypasses the harness.

The framing rules:

1. The supervisor generates a random 128-bit nonce for each runner process and passes it in the environment variable `JOLT_FRAME_NONCE`. The harness reads it and deletes it from the environment before any user code loads.
2. Every event is written as one line: the marker, then compact JSON, then `\n`. The marker is the ASCII record separator (`0x1E`), the nonce as 32 lowercase hex characters, and a second `0x1E`. JSON never contains a raw newline, so an event never spans lines.
3. The supervisor splits stdout into lines. A line without the marker is user output. In a line with the marker, the bytes before it are user output (a partial line the user wrote without a newline) and the bytes after it are one event.
4. Each event is written with a single synchronous write, so a frame is never interleaved with user writes from the same thread.
5. The harness intercepts `console.*` and `process.stdout/stderr.write` so most user output arrives as `console` events with the originating line. Output that bypasses it arrives as plain stdout or stderr text, shown in the console without a line number.
6. Commands from the supervisor to the harness travel on stdin as NDJSON. User code cannot read stdin; this is documented.
7. The first event a harness sends is `ready`, carrying the protocol version. The supervisor refuses to talk to a harness whose major protocol version differs.

### Consequences

- Good, because user code that prints JSON shaped like an event, the marker byte, or a guessed nonce is treated as text; it would need to read the nonce from the harness's memory to forge an event.
- Good, because a partial user line never merges into, or breaks, the next event.
- Bad, because stdin is not available to user code.
- Bad, because writes from worker threads could, in principle, interleave inside a large frame. Events are kept small and size-capped (section 6.3), and this limit is documented.

### Confirmation

Conformance tests on every installed runtime print event-shaped JSON, the marker byte, a fake nonce, and partial lines from user code, and assert that the supervisor's event stream is unchanged. Protocol reference: `docs/reference/protocol.md` (written with the protocol in M1).

## Pros and Cons of the Options

### Dedicated fd 3

- Good, because user output and events are physically separate.
- Bad, because Rust's standard library cannot pass extra descriptors without `unsafe` code, Windows has no fd 3 for non-Node children, and Deno cannot open an inherited descriptor by number.

### Local socket or TCP

- Good, because it is a clean separate channel.
- Bad, because Deno would need `--allow-net`, which then also applies to user code and undermines the permission toggles; it also adds ports, cleanup and firewall prompts.

### Plain NDJSON with interception only

- Bad, because any write that bypasses interception corrupts the stream.

### Length-prefixed binary frames

- Bad, because a stray user write breaks framing, and resynchronising is harder than finding a marker.
