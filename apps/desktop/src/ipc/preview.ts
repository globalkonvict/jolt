// preview.ts: the `Ipc` implementation for an ordinary browser, replaying recorded runs.
//
// Why it exists: BUILD_BRIEF section 4.3. `pnpm dev:web` runs the whole UI in a
// browser for design work, Playwright tests and screenshots. A browser cannot
// start Node.js, so this replays runs recorded from the real engine by
// `cargo run -p jolt-core --example record_fixtures` (see apps/desktop/fixtures).
// Code with no recording is said plainly, never faked.
// Talks to: `fixtures/recordings.json` only.

import type { Event } from '@jolt/protocol';
import type { Installed, RunStart } from '@jolt/protocol/ipc';
import { NotRecorded } from './errors';
import recorded from './fixtures/recordings.json';
import { previewTerminal } from './previewTerminal';
import { previewTools } from './previewTools';
import { storedFiles } from './storedFiles';
import type { Ipc } from './types';

/** One run recorded from the real engine. */
export interface Recording {
  /** The snippet's file name without extension, such as `welcome`. */
  name: string;
  /** The file name the run used, such as `scratch.ts`. */
  filename: string;
  /** The code that ran. */
  code: string;
  /** The runtime id it ran on. */
  runtime: string;
  /** What the backend answered. */
  start: RunStart;
  /** Every event of the run, in order. */
  events: Event[];
  /** Replies to `expand` for every handle the run reported. */
  expanded: Event[];
}

/** The recordings file. */
export interface Recordings {
  /** What `runtimes` returned on the recording machine, with home folders hidden. */
  runtimes: Installed[];
  /** The recorded runs. */
  runs: Recording[];
}

/**
 * The code of a recorded snippet, such as `errors`, for `?snippet=` in the address.
 * @param name the snippet's name
 * @param recordings the recordings to look in
 */
export function recordedCode(name: string, recordings: Recordings = recorded as Recordings) {
  return recordings.runs.find((r) => r.name === name)?.code ?? null;
}

/**
 * Creates the browser implementation of {@link Ipc}.
 * @param recordings the runs to replay; the bundled fixtures by default
 * @param delayMs how long a replayed run takes to report, to feel like a real one
 * @param storage where settings, the session, snippets and packages are kept
 * @param noRuntimes start as if no runtime is installed; `?runtimes=none` in the address
 */
export function createPreviewIpc(
  recordings: Recordings = recorded as Recordings,
  delayMs = 15,
  storage: Storage = window.localStorage,
  noRuntimes = new URLSearchParams(window.location.search).get('runtimes') === 'none',
): Ipc {
  let nextRun = 1;
  /** The run each tab is replaying, so `expand` and `stop` reach it. */
  const live = new Map<
    string,
    { runId: number; recording: Recording; onEvent: (e: Event) => void; timer: number }
  >();
  const withRun = <T extends Event>(event: T, runId: number): T =>
    'runId' in event ? { ...event, runId } : event;

  return {
    ...storedFiles(storage),
    ...previewTools(recordings.runtimes, storage, noRuntimes),
    ...previewTerminal(),
    kind: 'preview',
    async run(spec, onEvent) {
      const recording = recordings.runs.find(
        (r) => r.runtime === spec.runtime && r.code.trimEnd() === spec.code.trimEnd(),
      );
      if (!recording) throw new NotRecorded();
      if (recording.start.status === 'syntaxError') return recording.start;
      this.stop(spec.tab);
      const runId = nextRun++;
      const timer = window.setTimeout(() => {
        for (const event of recording.events) onEvent(withRun(event, runId));
      }, delayMs);
      live.set(spec.tab, { runId, recording, onEvent, timer });
      return { ...recording.start, runId };
    },
    async stop(tab) {
      const current = live.get(tab);
      if (current) window.clearTimeout(current.timer);
    },
    async expand(tab, runId, handle) {
      const current = live.get(tab);
      if (current?.runId !== runId) return;
      const reply = current.recording.expanded.find(
        (e) => e.type === 'expanded' && e.handle === handle,
      );
      const value = { kind: 'other', description: 'not recorded in browser preview' } as const;
      current.onEvent(reply ? withRun(reply, runId) : { type: 'expanded', runId, handle, value });
    },
    async closeTab(tab) {
      await this.stop(tab);
      live.delete(tab);
    },
  };
}
