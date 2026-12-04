// types.ts: the one interface the frontend uses to reach the backend.
//
// Why it exists: BUILD_BRIEF section 4.3 requires that the UI talks to the
// backend only through one typed module, with two implementations: Tauri
// (the desktop app) and recorded fixtures (`pnpm dev:web` in a browser).
// Talks to: the generated types in `@jolt/protocol`. Implementations:
// `tauri.ts` and `preview.ts`; `index.ts` picks one.

import type { Event } from '@jolt/protocol';
import type { Installed, RunSpec, RunStart } from '@jolt/protocol/ipc';

/** Everything the frontend can ask of the backend. Command reference: docs/reference/ipc.md. */
export interface Ipc {
  /** `desktop` in the Tauri app; `preview` in a browser, replaying recorded runs. */
  readonly kind: 'desktop' | 'preview';
  /** Finds the installed runtimes. Slow: each one is started once to read its version. */
  runtimes(): Promise<Installed[]>;
  /**
   * Runs a tab's code. Every event of this run, and only of this run, goes to `onEvent`.
   * Rejects when the run could not start (for example, the runtime is gone).
   */
  run(spec: RunSpec, onEvent: (event: Event) => void): Promise<RunStart>;
  /** Stops the tab's run, if one is going. */
  stop(tab: string): Promise<void>;
  /** Asks for one more level of a truncated value; the reply is an `expanded` event. */
  expand(tab: string, runId: number, handle: number): Promise<void>;
  /** Stops the tab's run and its warm runner. */
  closeTab(tab: string): Promise<void>;
}
