// fakeIpc.ts: an `Ipc` whose runs the test drives by hand.
//
// Why it exists: controller and component tests need to send events at chosen
// moments, including late events from an old run. Test-only; not shipped.
// Talks to: the `Ipc` interface.

import type { Event } from '@jolt/protocol';
import type { Installed, RunSpec, RunStart } from '@jolt/protocol/ipc';
import { previewTerminal } from '../ipc/previewTerminal';
import { previewTools } from '../ipc/previewTools';
import { memoryStorage, storedFiles } from '../ipc/storedFiles';
import type { Ipc } from '../ipc/types';
import { runtime } from './build';

/** One `run` call the fake received. */
export interface FakeRun {
  /** What was asked. */
  spec: RunSpec;
  /** Sends an event to this run's listener. */
  emit(...events: Event[]): void;
  /** The run id the fake answered with. */
  runId: number;
}

/** A hand-driven `Ipc`, with a log of what was asked. */
export interface FakeIpc extends Ipc {
  /** Every run asked for, oldest first. */
  runs: FakeRun[];
  /** Every call other than `run`, as text. */
  calls: string[];
}

/**
 * Creates a fake backend.
 * @param options runtimes to report, and how to answer `run`
 */
export function fakeIpc(
  options: {
    runtimes?: Installed[];
    answer?: (spec: RunSpec, runId: number) => RunStart | Error;
    storage?: Storage;
  } = {},
): FakeIpc {
  let nextRun = 100;
  const runs: FakeRun[] = [];
  const calls: string[] = [];
  return {
    ...storedFiles(options.storage ?? memoryStorage()),
    kind: 'desktop',
    runs,
    calls,
    ...previewTools(options.runtimes ?? [runtime()], memoryStorage(), false, 0),
    ...previewTerminal(),
    async run(spec, onEvent) {
      const runId = nextRun++;
      runs.push({ spec, runId, emit: (...events) => events.forEach(onEvent) });
      const answer = options.answer?.(spec, runId) ?? {
        status: 'started',
        runId,
        warnings: [],
        missingPackages: [],
      };
      if (answer instanceof Error) throw answer;
      return answer;
    },
    async stop(tab) {
      calls.push(`stop ${tab}`);
    },
    async expand(tab, runId, handle) {
      calls.push(`expand ${tab} ${runId} ${handle}`);
    },
    async closeTab(tab) {
      calls.push(`close ${tab}`);
    },
  };
}
