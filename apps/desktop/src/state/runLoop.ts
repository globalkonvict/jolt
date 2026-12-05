// runLoop.ts: sends a tab's code to the backend and routes its events.
//
// Why it exists: one place builds a run (code, runtime, folder, environment),
// gives it a token, and feeds its events to `run.ts`, which decides what is
// shown. A run asked for while another is still being prepared (reading a
// `.env` file) wins: the older one is never sent, so it cannot stop the newer
// one in the backend. A tab comparing runtimes is sent once per runtime, each
// under its own key, with one token (ADR 0024). A job (a benchmark, ADR 0025)
// runs other code, uninstrumented, under a key of its own.
// Talks to: `ipc` (the backend), `run.ts` (result rules), the stores.

import type { Event } from '@jolt/protocol';
import type { RunSpec } from '@jolt/protocol/ipc';
import { type EnvVars, mergeEnv, parseDotenv } from '../env/dotenv';
import type { Ipc } from '../ipc';
import { NotRecorded } from '../ipc/errors';
import type { Settings } from '../settings/registry';
import { strings } from '../strings';
import type { AppState } from './controller';
import { apply, begin, emptyTab, failed, reveal, started, type TabRun } from './run';
import { comparedRuntimes, compareKey, type Tab } from './session';
import type { Store } from './store';

/** A started run stays off screen at most this long after the backend answers, then shows what it has so far. */
export const REVEAL_AFTER_MS = 150;
/** Events arriving within this window are applied in one update. */
const BATCH_MS = 8;

/**
 * A run of a tab other than its own: other code, not instrumented, under its own
 * key, on the tab's runtime, folder and environment (benchmarks, ADR 0025).
 */
export interface Job {
  /** Where its events go, such as `<tab id>#bench`. */
  key: string;
  /** The code to run. */
  code: string;
  /** Its time limit. */
  timeoutMs: number;
}

/** Starting, scheduling and stopping runs. */
export interface RunLoop {
  /**
   * Runs a tab now; `note` is a notice to show once it starts, as a run clears
   * older ones. With a `job`, runs that instead of the tab's own code.
   */
  run(tabId: string, note?: string | null, job?: Job): void;
  /** Runs a tab after the live-mode pause, unless it is edited again first. */
  schedule(tabId: string): void;
  /** Drops a scheduled run. */
  cancel(tabId: string): void;
  /** Changes one tab's run state. */
  updateRun(tabId: string, change: (run: TabRun) => TabRun): void;
}

/**
 * Creates the run loop over the window's stores.
 * @param ipc the backend
 * @param app window state: tabs, runtimes, global environment, notice
 * @param runs each tab's runs
 * @param settings run limits and the live-mode pause
 * @param onMissing called when a run imports packages that are not installed
 */
export function createRunLoop(
  ipc: Ipc,
  app: Store<AppState>,
  runs: Store<Record<string, TabRun>>,
  settings: Store<Settings>,
  onMissing: (tabId: string, names: string[]) => void = () => {},
): RunLoop {
  const debounce = new Map<string, ReturnType<typeof setTimeout>>();
  const latest = new Map<string, number>();
  let nextToken = 1;

  const notice = (text: string | null) => app.update((s) => ({ ...s, notice: text }));
  const updateRun = (id: string, change: (r: TabRun) => TabRun) =>
    runs.update((all) => {
      const before = all[id] ?? emptyTab();
      const after = change(before);
      return after === before ? all : { ...all, [id]: after };
    });

  /**
   * Sends one run: the tab's own (`key` is the tab id) or one compared runtime's.
   * Only the tab's own run reports notices and missing packages.
   */
  function send(
    tab: Tab,
    key: string,
    token: number,
    runtime: { id: string; path: string },
    env: EnvVars,
    warning: string | null,
    job: Job | null,
  ) {
    const own = key === tab.id;
    const values = settings.get();
    let batch: Event[] = [];
    let scheduled = false;
    const flush = () => {
      const events = batch;
      batch = [];
      scheduled = false;
      updateRun(key, (r) => apply(r, token, events));
    };
    const onEvent = (event: Event) => {
      batch.push(event);
      if (!scheduled) {
        scheduled = true;
        setTimeout(flush, BATCH_MS);
      }
    };
    const spec: RunSpec = {
      tab: key,
      code: job?.code ?? tab.code,
      filename: tab.filename,
      folder: tab.folder,
      runtime: runtime.id,
      runtimePath: runtime.path,
      logpoints: tab.logpoints,
      timeoutMs: job?.timeoutMs ?? values['run.timeoutMs'],
      loopCap: values['run.loopCap'],
      env,
      // Only Deno has permission flags; other runtimes ignore these (ADR 0024).
      permissions: {
        read: values['runtimes.denoRead'],
        write: values['runtimes.denoWrite'],
        net: values['runtimes.denoNet'],
        env: values['runtimes.denoEnv'],
        run: values['runtimes.denoRun'],
        sys: values['runtimes.denoSys'],
        ffi: values['runtimes.denoFfi'],
        import: values['runtimes.denoImport'],
      },
      instrument: job === null,
    };
    ipc.run(spec, onEvent).then(
      (start) => {
        updateRun(key, (r) => started(r, token, start));
        // Timed from the start, not the request: a run revealed before the backend
        // answers would lose its run id, its warnings and its missing packages.
        if (start.status === 'started') {
          setTimeout(() => updateRun(key, (r) => reveal(r, token)), REVEAL_AFTER_MS);
        }
        if (!own) return;
        notice(warning);
        if (start.status === 'started' && start.missingPackages.length > 0) {
          onMissing(tab.id, start.missingPackages);
        }
      },
      (error: unknown) => fail(key, token, error),
    );
  }

  function fail(tabId: string, token: number, error: unknown) {
    updateRun(tabId, (r) => failed(r, token));
    notice(
      error instanceof NotRecorded
        ? strings.status.notRecorded
        : strings.status.runFailed(error instanceof Error ? error.message : String(error)),
    );
  }

  function run(tabId: string, note: string | null = null, job: Job | null = null) {
    // A job (a benchmark) runs beside the tab's own run, so a live run still waiting must happen.
    if (!job) clearTimeout(debounce.get(tabId));
    const state = app.get();
    const tab = state.tabs.find((t) => t.id === tabId);
    const runtimes = tab ? comparedRuntimes(state.runtimes, tab) : [];
    if (!tab || runtimes.length === 0) {
      if (state.runtimes !== null) notice(strings.status.noRuntime);
      return;
    }
    const token = nextToken++;
    const targets = job
      ? [{ key: job.key, runtime: runtimes[0] }]
      : runtimes.map((runtime, index) => ({
          key: index === 0 ? tab.id : compareKey(tab.id, runtime.path),
          runtime,
        }));
    // Keyed by the first target, so a job and the tab's own run never cancel each other.
    const first = targets[0].key;
    latest.set(first, token);
    for (const { key } of targets) updateRun(key, (r) => begin(r, token));
    const sendAll = (env: EnvVars, warning: string | null = null) => {
      for (const { key, runtime } of targets) send(tab, key, token, runtime, env, warning, job);
    };
    const envFile = tab.envFile;
    if (envFile === null) {
      sendAll(mergeEnv(state.globalEnv, tab.env), note);
      return;
    }
    ipc.readEnvFile(envFile).then(
      (text) => {
        if (latest.get(first) !== token) return;
        const file = parseDotenv(text);
        const skipped =
          file.badLines.length > 0 ? strings.env.fileBadLines(envFile, file.badLines) : null;
        const notes = [note, skipped].filter((n) => n !== null);
        sendAll(mergeEnv(state.globalEnv, file.vars, tab.env), notes.join(' ') || null);
      },
      (error: unknown) => {
        if (latest.get(first) !== token) return;
        const failure = new Error(strings.env.fileFailed(envFile, String(error)));
        for (const { key } of targets) fail(key, token, failure);
      },
    );
  }

  return {
    run,
    schedule(tabId) {
      clearTimeout(debounce.get(tabId));
      debounce.set(
        tabId,
        setTimeout(() => run(tabId), settings.get()['run.debounceMs']),
      );
    },
    cancel(tabId) {
      clearTimeout(debounce.get(tabId));
      // A run still reading its .env file must not start after Stop or closing the tab.
      latest.delete(tabId);
    },
    updateRun,
  };
}
