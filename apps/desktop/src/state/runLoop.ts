// runLoop.ts: sends a tab's code to the backend and routes its events.
//
// Why it exists: one place builds a run (code, runtime, folder, environment),
// gives it a token, and feeds its events to `run.ts`, which decides what is
// shown. A run asked for while another is still being prepared (reading a
// `.env` file) wins: the older one is never sent, so it cannot stop the newer
// one in the backend.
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
import { runtimeOf, type Tab } from './session';
import type { Store } from './store';

/** A pending run stays off screen at most this long, then shows what it has so far. */
export const REVEAL_AFTER_MS = 150;
/** Events arriving within this window are applied in one update. */
const BATCH_MS = 8;

/** Starting, scheduling and stopping runs. */
export interface RunLoop {
  /** Runs a tab now. */
  run(tabId: string): void;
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

  function send(
    tab: Tab,
    token: number,
    runtime: { id: string; path: string },
    env: EnvVars,
    warning: string | null = null,
  ) {
    const values = settings.get();
    let batch: Event[] = [];
    let scheduled = false;
    const flush = () => {
      const events = batch;
      batch = [];
      scheduled = false;
      updateRun(tab.id, (r) => apply(r, token, events));
    };
    const onEvent = (event: Event) => {
      batch.push(event);
      if (!scheduled) {
        scheduled = true;
        setTimeout(flush, BATCH_MS);
      }
    };
    const spec: RunSpec = {
      tab: tab.id,
      code: tab.code,
      filename: tab.filename,
      folder: tab.folder,
      runtime: runtime.id,
      runtimePath: runtime.path,
      logpoints: tab.logpoints,
      timeoutMs: values['run.timeoutMs'],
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
    };
    ipc.run(spec, onEvent).then(
      (start) => {
        updateRun(tab.id, (r) => started(r, token, start));
        notice(warning);
        if (start.status === 'started' && start.missingPackages.length > 0) {
          onMissing(tab.id, start.missingPackages);
        }
      },
      (error: unknown) => fail(tab.id, token, error),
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

  function run(tabId: string) {
    clearTimeout(debounce.get(tabId));
    const state = app.get();
    const tab = state.tabs.find((t) => t.id === tabId);
    const runtime = tab && runtimeOf(state.runtimes, tab);
    if (!tab || !runtime) {
      if (state.runtimes !== null) notice(strings.status.noRuntime);
      return;
    }
    const token = nextToken++;
    latest.set(tabId, token);
    updateRun(tabId, (r) => begin(r, token));
    setTimeout(() => updateRun(tabId, (r) => reveal(r, token)), REVEAL_AFTER_MS);
    const envFile = tab.envFile;
    if (envFile === null) {
      send(tab, token, runtime, mergeEnv(state.globalEnv, tab.env));
      return;
    }
    ipc.readEnvFile(envFile).then(
      (text) => {
        if (latest.get(tabId) !== token) return;
        const file = parseDotenv(text);
        const skipped =
          file.badLines.length > 0 ? strings.env.fileBadLines(envFile, file.badLines) : null;
        send(tab, token, runtime, mergeEnv(state.globalEnv, file.vars, tab.env), skipped);
      },
      (error: unknown) => {
        if (latest.get(tabId) !== token) return;
        fail(tabId, token, new Error(strings.env.fileFailed(envFile, String(error))));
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
    },
    updateRun,
  };
}
