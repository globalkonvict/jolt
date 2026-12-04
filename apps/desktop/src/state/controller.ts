// controller.ts: the app's shared state and the run loop that feeds it.
//
// Why it exists: one place decides when code runs (live mode's debounce,
// Cmd/Ctrl+Enter, a runtime switch), sends it through the `Ipc`, and routes
// each run's events into `run.ts`, which decides what is shown. Components
// only read the two stores and call these functions.
// Talks to: `ipc` (the backend), `run.ts` (result rules), `store.ts`.

import type { Event } from '@jolt/protocol';
import type { Installed, RunSpec } from '@jolt/protocol/ipc';
import type { Ipc } from '../ipc';
import { NotRecorded } from '../ipc/errors';
import { strings } from '../strings';
import {
  apply,
  begin,
  emptyTab,
  failed,
  markStale,
  remap,
  reveal,
  started,
  type TabRun,
} from './run';
import { createStore, type Store } from './store';

/** One editor tab. */
export interface Tab {
  /** Stable id, also the backend's tab id. */
  id: string;
  /** Name shown in the tab strip. */
  title: string;
  /** The code. */
  code: string;
  /** File name for stacks and dialect, such as `scratch.ts`. */
  filename: string;
  /** Chosen runtime id, or null until runtimes are known. */
  runtimeId: string | null;
  /** 1-based lines with a logpoint. */
  logpoints: number[];
}

/** State shared across the window. */
export interface AppState {
  /** Which backend is answering; null until loaded. */
  ipcKind: Ipc['kind'] | null;
  /** Detected runtimes; null while scanning. */
  runtimes: Installed[] | null;
  /** Open tabs. */
  tabs: Tab[];
  /** The tab on screen. */
  activeId: string;
  /** Live runs after a pause in typing; manual waits for Run. */
  mode: 'live' | 'manual';
  /** Pause in typing before a live run, in milliseconds. */
  debounceMs: number;
  /** Wall-clock limit per run, in milliseconds. */
  timeoutMs: number;
  /** Values one line may report per run. */
  loopCap: number;
  /** The result open in the inspector. */
  selection: { tab: string; line: number } | null;
  /** Which bottom panel shows. */
  panel: 'console' | 'inspector';
  /** Whether the bottom panel is expanded. */
  panelOpen: boolean;
  /** A message for the status line, or null. */
  notice: string | null;
}

/** A pending run stays off screen at most this long, then shows what it has so far. */
export const REVEAL_AFTER_MS = 150;
/** Events arriving within this window are applied in one update. */
const BATCH_MS = 8;

/** The functions and stores components use. */
export interface Controller {
  /** Window-wide state. */
  app: Store<AppState>;
  /** Each tab's runs, by tab id. */
  runs: Store<Record<string, TabRun>>;
  /** Loads runtimes and runs the active tab. */
  init(): Promise<void>;
  /** Records an edit; in live mode, schedules a run. */
  edit(tabId: string, code: string): void;
  /** Moves line-anchored state after an edit (see `run.remap`). */
  remapLines(tabId: string, mapLine: (line: number) => number | null): void;
  /** Runs a tab now. */
  run(tabId: string): void;
  /** Stops a tab's run. */
  stop(tabId: string): void;
  /** Asks for one more level of a truncated value in the tab's shown run. */
  expand(tabId: string, handle: number): void;
  /** Picks a tab's runtime and runs it again. */
  setRuntime(tabId: string, runtimeId: string): void;
  /** Switches between live and manual mode; switching to live runs code edited since the last run. */
  setMode(mode: AppState['mode']): void;
  /** Adds or removes a logpoint and runs again in live mode. */
  toggleLogpoint(tabId: string, line: number): void;
  /** Opens a line's result in the inspector. */
  select(tabId: string, line: number | null): void;
  /** Shows a bottom panel, or toggles it when `panel` is omitted. */
  showPanel(panel?: AppState['panel']): void;
}

/**
 * Creates the controller for one window.
 * @param ipc the backend
 * @param initial starting state; tabs must contain the active tab
 */
export function createController(
  ipc: Ipc,
  initial: Pick<AppState, 'tabs' | 'activeId'>,
): Controller {
  const app = createStore<AppState>({
    ipcKind: null,
    runtimes: null,
    mode: 'live',
    debounceMs: 300,
    timeoutMs: 5_000,
    loopCap: 100,
    selection: null,
    panel: 'console',
    panelOpen: false,
    notice: null,
    ...initial,
  });
  const runs = createStore<Record<string, TabRun>>({});
  const debounce = new Map<string, ReturnType<typeof setTimeout>>();
  let nextToken = 1;

  const tab = (id: string) => app.get().tabs.find((t) => t.id === id);
  const updateTab = (id: string, change: (t: Tab) => Tab) =>
    app.update((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? change(t) : t)) }));
  const updateRun = (id: string, change: (r: TabRun) => TabRun) =>
    runs.update((all) => {
      const before = all[id] ?? emptyTab();
      const after = change(before);
      return after === before ? all : { ...all, [id]: after };
    });
  const notice = (text: string | null) => app.update((s) => ({ ...s, notice: text }));

  function run(tabId: string) {
    clearTimeout(debounce.get(tabId));
    const state = app.get();
    const current = tab(tabId);
    const runtime = state.runtimes?.find(
      (r) => r.id === current?.runtimeId && r.support.status === 'supported',
    );
    if (!current || !runtime) {
      if (state.runtimes !== null) notice(strings.status.noRuntime);
      return;
    }
    const token = nextToken++;
    updateRun(tabId, (r) => begin(r, token));
    setTimeout(() => updateRun(tabId, (r) => reveal(r, token)), REVEAL_AFTER_MS);
    let batch: Event[] = [];
    let scheduled = false;
    const flush = () => {
      const events = batch;
      batch = [];
      scheduled = false;
      updateRun(tabId, (r) => apply(r, token, events));
    };
    const onEvent = (event: Event) => {
      batch.push(event);
      if (!scheduled) {
        scheduled = true;
        setTimeout(flush, BATCH_MS);
      }
    };
    const spec: RunSpec = {
      tab: tabId,
      code: current.code,
      filename: current.filename,
      folder: null,
      runtime: runtime.id,
      runtimePath: runtime.path,
      logpoints: current.logpoints,
      timeoutMs: state.timeoutMs,
      loopCap: state.loopCap,
      env: [],
    };
    ipc.run(spec, onEvent).then(
      (start) => {
        updateRun(tabId, (r) => started(r, token, start));
        notice(null);
      },
      (error: unknown) => {
        updateRun(tabId, (r) => failed(r, token));
        notice(
          error instanceof NotRecorded
            ? strings.status.notRecorded
            : strings.status.runFailed(error instanceof Error ? error.message : String(error)),
        );
      },
    );
  }

  return {
    app,
    runs,
    async init() {
      app.update((s) => ({ ...s, ipcKind: ipc.kind }));
      const found = await ipc.runtimes();
      const preferred = found.find((r) => r.support.status === 'supported')?.id ?? null;
      app.update((s) => ({
        ...s,
        runtimes: found,
        tabs: s.tabs.map((t) => ({ ...t, runtimeId: t.runtimeId ?? preferred })),
      }));
      if (preferred === null) notice(strings.status.noRuntime);
      else run(app.get().activeId);
    },
    edit(tabId, code) {
      updateTab(tabId, (t) => ({ ...t, code }));
      if (app.get().mode !== 'live') {
        // Nothing will run until Run: the results on screen no longer match the code.
        updateRun(tabId, markStale);
        return;
      }
      clearTimeout(debounce.get(tabId));
      debounce.set(
        tabId,
        setTimeout(() => run(tabId), app.get().debounceMs),
      );
    },
    remapLines(tabId, mapLine) {
      updateRun(tabId, (r) => remap(r, mapLine));
      updateTab(tabId, (t) => ({
        ...t,
        logpoints: t.logpoints.flatMap((l) => mapLine(l) ?? []),
      }));
      app.update((s) => {
        if (s.selection?.tab !== tabId) return s;
        const line = mapLine(s.selection.line);
        return { ...s, selection: line === null ? null : { tab: tabId, line } };
      });
    },
    run,
    stop(tabId) {
      clearTimeout(debounce.get(tabId));
      void ipc.stop(tabId);
    },
    expand(tabId, handle) {
      const runId = runs.get()[tabId]?.shown?.runId;
      if (runId != null) void ipc.expand(tabId, runId, handle);
    },
    setRuntime(tabId, runtimeId) {
      updateTab(tabId, (t) => ({ ...t, runtimeId }));
      run(tabId);
    },
    setMode(mode) {
      app.update((s) => ({ ...s, mode }));
      // Results from before a manual-mode edit must not sit on screen in live mode.
      const active = app.get().activeId;
      if (mode === 'live' && runs.get()[active]?.stale) run(active);
    },
    toggleLogpoint(tabId, line) {
      updateTab(tabId, (t) => ({
        ...t,
        logpoints: t.logpoints.includes(line)
          ? t.logpoints.filter((l) => l !== line)
          : [...t.logpoints, line].sort((a, b) => a - b),
      }));
      if (app.get().mode === 'live') run(tabId);
    },
    select(tabId, line) {
      app.update((s) => ({
        ...s,
        selection: line === null ? null : { tab: tabId, line },
        ...(line === null ? {} : { panel: 'inspector' as const, panelOpen: true }),
      }));
    },
    showPanel(panel) {
      app.update((s) =>
        panel === undefined ? { ...s, panelOpen: !s.panelOpen } : { ...s, panel, panelOpen: true },
      );
    },
  };
}
