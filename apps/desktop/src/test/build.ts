// build.ts: small builders for protocol values, shared by the unit tests.
//
// Why it exists: events and previews have many fields; these keep each test
// about the one field it checks. Test-only; not shipped.
// Talks to: the generated protocol types.

import type { ErrorInfo, Event, Preview } from '@jolt/protocol';
import type { Installed } from '@jolt/protocol/ipc';

/** A number preview. */
export const num = (n: number): Preview => ({ kind: 'number', value: String(n) });

/** A string preview. */
export const str = (s: string): Preview => ({ kind: 'string', value: s, length: s.length });

/** A `value` event. */
export function value(runId: number, line: number, v: Preview, iteration = 0): Event {
  return { type: 'value', runId, line, column: 1, iteration, explicit: false, value: v };
}

/** A `console` event. */
export function log(runId: number, line: number | null, args: Preview[], method = 'log'): Event {
  return { type: 'console', runId, method, line, args };
}

/** An error. */
export function error(line: number | null, message = 'boom'): ErrorInfo {
  return {
    name: 'TypeError',
    message,
    stack: `TypeError: ${message}\n    at scratch.ts:${line}:1`,
    line,
    column: 1,
  };
}

/** A `finished` event. */
export function finished(runId: number, durationMs = 1.5): Event {
  return { type: 'finished', runId, durationMs, capped: [] };
}

/** A supported runtime. */
export function runtime(id = 'node', name = 'Node.js'): Installed {
  return {
    id,
    name,
    version: { major: 24, minor: 1, patch: 0 },
    path: `/usr/bin/${id}`,
    foundBy: 'PATH',
    support: { status: 'supported' },
  };
}
