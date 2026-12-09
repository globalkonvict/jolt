// controller.ts: the app's shared state and the actions components call.
//
// Why it exists: components only read stores and call these functions, so the
// rules (when code runs, what a tab switch does, what closing the last tab
// leaves) are in one tested place. Running itself is in `runLoop.ts`; what a
// run shows is in `run.ts`.
// Talks to: `ipc` (the backend), `runLoop.ts`, `run.ts`, `session.ts`, the stores.

import type { Installed } from '@jolt/protocol/ipc';
import { BENCH_MS_PER_CASE, type BenchCase, benchProgram } from '../bench/program';
import type { EnvVars } from '../env/dotenv';
import type { Ipc } from '../ipc';
import { defaults, type SettingId, type Settings } from '../settings/registry';
import { strings } from '../strings';
import { createPackageActions, type PackageActions } from './packages';
import { markStale, remap, type TabRun } from './run';
import { createRunLoop } from './runLoop';
import {
  benchKey,
  CODE_EXTENSION,
  compareKey,
  freeName,
  MAX_COMPARED,
  newTab,
  runtimeOf,
  type Session,
  type Tab,
} from './session';
import { createStore, type Store } from './store';

export { REVEAL_AFTER_MS } from './runLoop';
export type { Tab } from './session';

/** A floating sheet: at most one is open. */
export type SheetKind =
  | 'palette'
  | 'themes'
  | 'shortcuts'
  | 'snippets'
  | 'saveSnippet'
  | 'env'
  | 'globalEnv'
  | 'compare'
  | 'benchmark';

/** An automatic package install waits this long after the code last changed. */
export const AUTO_INSTALL_AFTER_MS = 2000;
/** How many closed tabs can be reopened. */
const MAX_CLOSED = 20;

/** State shared across the window. */
export interface AppState {
  /** What fills the window below the strip: code, settings, or first-run onboarding. */
  screen: 'workspace' | 'settings' | 'onboarding';
  /**
   * Whether the Settings tab is in the strip; true whenever settings show. Window
   * state only: it is not a code tab, so it never runs and is not saved in the session.
   */
  settingsOpen: boolean;
  /** The open sheet, or null. */
  sheet: SheetKind | null;
  /** Which backend is answering; null until loaded. */
  ipcKind: Ipc['kind'] | null;
  /** Detected runtimes; null while scanning. */
  runtimes: Installed[] | null;
  /** Open tabs, in strip order. */
  tabs: Tab[];
  /** The tab on screen. */
  activeId: string;
  /** Environment variables every tab gets. */
  globalEnv: EnvVars;
  /** The result open in the inspector. */
  selection: { tab: string; line: number } | null;
  /** Which bottom panel shows. */
  panel: 'console' | 'inspector' | 'packages' | 'terminal';
  /** Whether the bottom panel is expanded. */
  panelOpen: boolean;
  /** A message for the status line, or null. */
  notice: string | null;
  /** A short success message (a snippet saved, Node.js installed), in plain ink until the next edit. */
  info: string | null;
  /** A keyboard hint for the part that has focus (how to leave the editor), or null. */
  hint: string | null;
  /** The tab whose name is being edited in the strip, or null. */
  renaming: string | null;
  /** What the settings search holds when Settings opens, such as `deno`. */
  settingsQuery: string;
}

/** The functions and stores components use. */
export interface Controller {
  /** The backend, for surfaces that read files (snippets, environment files). */
  ipc: Ipc;
  /** Window-wide state. */
  app: Store<AppState>;
  /** Each tab's runs, by tab id. */
  runs: Store<Record<string, TabRun>>;
  /** Every setting's value. */
  settings: Store<Settings>;
  /** The package list and its install and remove actions. */
  packages: PackageActions;
  /**
   * Detects runtimes and runs the active tab; again when called again (Scan again).
   * With no supported runtime, the onboarding screen shows instead of the code.
   */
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
  /** Picks a tab's runtime by the path of one detected install, and runs it again. */
  setRuntime(tabId: string, path: string): void;
  /** Runs the tab on these other runtimes too, side by side (ADR 0024); empty stops comparing. */
  setCompare(tabId: string, paths: string[]): void;
  /**
   * Times pieces of the tab's code against each other on its runtime (ADR 0025).
   * Returns the line whose value holds the results.
   */
  benchmark(tabId: string, cases: readonly BenchCase[]): number;
  /** Stops a tab's benchmark. */
  stopBenchmark(tabId: string): void;
  /** Stops a tab's benchmark, closes its runner and forgets its results. */
  endBenchmark(tabId: string): void;
  /** Switches between live and manual mode; switching to live runs code edited since the last run. */
  setMode(mode: 'live' | 'manual'): void;
  /** Changes one setting. */
  setSetting<K extends SettingId>(id: K, value: Settings[K]): void;
  /** Adds or removes a logpoint and runs again in live mode. */
  toggleLogpoint(tabId: string, line: number): void;
  /** Opens a line's result in the inspector. */
  select(tabId: string, line: number | null): void;
  /** Shows a bottom panel, or toggles it when `panel` is omitted. */
  showPanel(panel?: AppState['panel']): void;
  /** Opens a sheet, or closes the open one with null. */
  openSheet(sheet: SheetKind | null): void;
  /**
   * Shows the settings page, its search starting at `query`, opening its tab
   * when needed (there is only ever one); or goes back to the code, leaving that
   * tab open (onboarding while no runtime is found).
   */
  showScreen(screen: AppState['screen'], query?: string): void;
  /** Closes the Settings tab and, when settings were shown, goes back to the code. */
  closeSettings(): void;
  /** Opens a new tab after the active one, shows it, and returns its id. */
  newTab(code?: string, filename?: string): string;
  /** Closes a tab; closing the last one leaves a fresh empty tab. */
  closeTab(tabId: string): void;
  /** Opens the most recently closed tab again, with its code; nothing if none was closed. */
  reopenTab(): void;
  /** Shows a tab, running it if it has not run yet. */
  activate(tabId: string): void;
  /** Shows the tab `offset` places along the strip, wrapping around; an open Settings tab is last. */
  cycleTab(offset: number): void;
  /** Renames a tab; returns an error message, or null when renamed. */
  renameTab(tabId: string, filename: string): string | null;
  /** Sets the project folder a tab runs in (null for none) and runs it again. */
  setFolder(tabId: string, folder: string | null): void;
  /** Sets a tab's own variables and its `.env` file, then runs it again. */
  setTabEnv(tabId: string, env: EnvVars, envFile: string | null): void;
  /** Sets the variables every tab gets, then runs the active tab again. */
  setGlobalEnv(env: EnvVars): void;
  /** Starts or ends editing a tab's name in the strip. */
  startRename(tabId: string | null): void;
  /** Installs the packages a tab's latest run is missing, then runs it again. */
  installMissing(tabId: string): Promise<void>;
  /**
   * Asks for a project folder for a tab, then uses the runtime the project asks
   * for when one is installed.
   */
  openFolder(tabId: string): Promise<void>;
  /** The tab's code formatted per the settings, or null after showing why it could not be. */
  formatCode(tabId: string): Promise<string | null>;
}

// Longer than the 50-line guide (AGENTS.md), on purpose: this function is one
// object of short actions that share the stores it creates. Splitting it would
// pass those stores between files for no gain; the parts with logic of their own
// already live elsewhere (runLoop.ts, run.ts, packages.ts, session.ts).
/**
 * Creates the controller for one window.
 * @param ipc the backend
 * @param session the tabs to open; must contain the active tab
 * @param options stored settings and global variables, when there are any
 */
export function createController(
  ipc: Ipc,
  session: Session,
  options: { settings?: Settings; globalEnv?: EnvVars } = {},
): Controller {
  const app = createStore<AppState>({
    screen: 'workspace',
    settingsOpen: false,
    sheet: null,
    ipcKind: null,
    runtimes: null,
    globalEnv: options.globalEnv ?? [],
    selection: null,
    panel: 'console',
    panelOpen: false,
    notice: null,
    info: null,
    hint: null,
    renaming: null,
    settingsQuery: '',
    ...session,
  });
  const runs = createStore<Record<string, TabRun>>({});
  const settings = createStore<Settings>(options.settings ?? defaults());
  const packages = createPackageActions(ipc, settings);
  // A pause in typing starts a live run, so an import can name a half-typed
  // package; install only once the code has stayed the same a while longer.
  const autoInstall = new Map<string, ReturnType<typeof setTimeout>>();
  const loop = createRunLoop(ipc, app, runs, settings, (tabId) => {
    if (!settings.get()['packages.autoInstall']) return;
    const code = tab(tabId)?.code;
    clearTimeout(autoInstall.get(tabId));
    autoInstall.set(
      tabId,
      setTimeout(() => {
        if (tab(tabId)?.code === code) void controller.installMissing(tabId);
      }, AUTO_INSTALL_AFTER_MS),
    );
  });
  let nextTab = 1;

  const tab = (id: string) => app.get().tabs.find((t) => t.id === id);
  const live = () => settings.get()['run.mode'] === 'live';
  const updateTab = (id: string, change: (t: Tab) => Tab) =>
    app.update((s) => ({ ...s, tabs: s.tabs.map((t) => (t.id === id ? change(t) : t)) }));
  /** The runtime for a new tab: the preferred one if found, else the first supported. */
  const preferredRuntime = () => {
    const supported = (app.get().runtimes ?? []).filter((r) => r.support.status === 'supported');
    const wanted = settings.get()['runtimes.preferred'];
    return (supported.find((r) => r.id === wanted) ?? supported[0])?.id ?? null;
  };
  /** `filename`, or `name-2.ts` and so on when a tab already has it: two tabs never share a name. */
  const unusedName = (filename?: string) => {
    const taken = app.get().tabs.map((t) => t.filename);
    const dot = filename?.lastIndexOf('.') ?? -1;
    return filename && dot > 0
      ? freeName(taken, filename.slice(0, dot), filename.slice(dot + 1))
      : freeName(taken);
  };
  const closed: Tab[] = [];
  /** Every backend key a tab runs under: its own, then one per compared runtime (ADR 0024). */
  const keysOf = (t: Tab) => [t.id, ...t.compare.map((path) => compareKey(t.id, path))];
  const dropRun = (key: string) => runs.update(({ [key]: _gone, ...rest }) => rest);
  const freshId = () => {
    const taken = new Set(app.get().tabs.map((t) => t.id));
    while (taken.has(`tab-${nextTab}`)) nextTab++;
    return `tab-${nextTab++}`;
  };

  const controller: Controller = {
    ipc,
    app,
    runs,
    settings,
    packages,
    async init() {
      app.update((s) => ({ ...s, ipcKind: ipc.kind }));
      const values = settings.get();
      const pinned = (['node', 'bun', 'deno'] as const)
        .map((id): [string, string] => [id, values[`runtimes.${id}Path`].trim()])
        .filter(([, path]) => path !== '');
      app.update((s) => (s.runtimes === null ? s : { ...s, runtimes: null }));
      const found = await ipc.runtimes(pinned);
      const usableFound = found.some((r) => r.support.status === 'supported');
      // With no supported runtime there is nothing to run code in, so onboarding shows (section 5.2).
      app.update((s) => ({
        ...s,
        runtimes: found,
        screen: !usableFound ? 'onboarding' : s.screen === 'onboarding' ? 'workspace' : s.screen,
      }));
      const preferred = preferredRuntime();
      const usable = (id: string | null) =>
        found.some((r) => r.id === id && r.support.status === 'supported');
      const present = (path: string) =>
        found.some((r) => r.path === path && r.support.status === 'supported');
      const lostCompared = app.get().tabs.some((t) => !t.compare.every(present));
      app.update((s) => ({
        ...s,
        tabs: s.tabs.map((t) => ({
          ...(usable(t.runtimeId) ? t : { ...t, runtimeId: preferred, runtimePath: null }),
          compare: t.compare.filter(present),
        })),
      }));
      if (preferred === null) app.update((s) => ({ ...s, notice: strings.status.noRuntime }));
      else loop.run(app.get().activeId, lostCompared ? strings.compare.removed : null);
    },
    edit(tabId, code) {
      updateTab(tabId, (t) => ({ ...t, code }));
      if (app.get().info !== null) app.update((s) => ({ ...s, info: null }));
      // Nothing will run until Run: the results on screen no longer match the code.
      const edited = tab(tabId);
      if (live()) loop.schedule(tabId);
      else for (const key of edited ? keysOf(edited) : []) loop.updateRun(key, markStale);
    },
    remapLines(tabId, mapLine) {
      const moved = tab(tabId);
      for (const key of moved ? keysOf(moved) : []) loop.updateRun(key, (r) => remap(r, mapLine));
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
    run: loop.run,
    stop(tabId) {
      loop.cancel(tabId);
      const stopped = tab(tabId);
      for (const key of stopped ? keysOf(stopped) : [tabId]) void ipc.stop(key);
    },
    expand(tabId, handle) {
      const runId = runs.get()[tabId]?.shown?.runId;
      if (runId != null) void ipc.expand(tabId, runId, handle);
    },
    setRuntime(tabId, path) {
      const chosen = app.get().runtimes?.find((r) => r.path === path);
      if (!chosen) return;
      updateTab(tabId, (t) => ({ ...t, runtimeId: chosen.id, runtimePath: chosen.path }));
      loop.run(tabId);
    },
    setCompare(tabId, paths) {
      const before = tab(tabId);
      if (!before) return;
      const own = runtimeOf(app.get().runtimes, before)?.path;
      const next = [...new Set(paths)].filter((p) => p !== own).slice(0, MAX_COMPARED - 1);
      for (const path of before.compare) {
        if (next.includes(path)) continue;
        const key = compareKey(tabId, path);
        void ipc.closeTab(key);
        dropRun(key);
      }
      updateTab(tabId, (t) => ({ ...t, compare: next }));
      if (next.length > 0) loop.run(tabId);
    },
    benchmark(tabId, cases) {
      const program = benchProgram(tab(tabId)?.code ?? '', cases);
      const timeoutMs = settings.get()['run.timeoutMs'] + cases.length * BENCH_MS_PER_CASE;
      loop.run(tabId, null, { key: benchKey(tabId), code: program.code, timeoutMs });
      return program.line;
    },
    stopBenchmark(tabId) {
      void ipc.stop(benchKey(tabId));
    },
    endBenchmark(tabId) {
      void ipc.closeTab(benchKey(tabId));
      dropRun(benchKey(tabId));
    },
    setMode(mode) {
      controller.setSetting('run.mode', mode);
      // Results from before a manual-mode edit must not sit on screen in live mode.
      const active = app.get().activeId;
      if (mode === 'live' && runs.get()[active]?.stale) loop.run(active);
    },
    setSetting(id, value) {
      settings.update((s) => (s[id] === value ? s : { ...s, [id]: value }));
    },
    toggleLogpoint(tabId, line) {
      updateTab(tabId, (t) => ({
        ...t,
        logpoints: t.logpoints.includes(line)
          ? t.logpoints.filter((l) => l !== line)
          : [...t.logpoints, line].sort((a, b) => a - b),
      }));
      if (live()) loop.run(tabId);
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
    openSheet(sheet) {
      app.update((s) => (s.sheet === sheet ? s : { ...s, sheet }));
    },
    showScreen(screen, query = '') {
      // Without a runtime the code window cannot run anything: "back to code" means onboarding.
      const none = app.get().runtimes?.every((r) => r.support.status !== 'supported') ?? false;
      const next = screen === 'workspace' && none ? 'onboarding' : screen;
      app.update((s) => {
        if (s.screen === next) return s;
        const settingsOpen = s.settingsOpen || next === 'settings';
        return { ...s, screen: next, settingsOpen, sheet: null, settingsQuery: query };
      });
    },
    closeSettings() {
      controller.showScreen('workspace');
      app.update((s) => (s.settingsOpen ? { ...s, settingsOpen: false } : s));
    },
    newTab(code = '', filename) {
      const id = freshId();
      const created = { ...newTab(id, unusedName(filename), code), runtimeId: preferredRuntime() };
      app.update((s) => {
        const at = s.tabs.findIndex((t) => t.id === s.activeId) + 1;
        return { ...s, tabs: [...s.tabs.slice(0, at), created, ...s.tabs.slice(at)], activeId: id };
      });
      if (code.trim() !== '') loop.run(id);
      return id;
    },
    closeTab(tabId) {
      const { tabs, activeId } = app.get();
      const index = tabs.findIndex((t) => t.id === tabId);
      if (index < 0) return;
      loop.cancel(tabId);
      for (const key of keysOf(tabs[index])) void ipc.closeTab(key);
      if (tabs.length === 1) controller.newTab();
      app.update((s) => {
        const rest = s.tabs.filter((t) => t.id !== tabId);
        const nextActive =
          s.activeId !== tabId ? s.activeId : rest[Math.min(index, rest.length - 1)].id;
        const selection = s.selection?.tab === tabId ? null : s.selection;
        return { ...s, tabs: rest, activeId: nextActive, selection };
      });
      for (const key of keysOf(tabs[index])) dropRun(key);
      if (activeId === tabId) controller.activate(app.get().activeId);
      // Closing has no confirmation, so a stray Mod-W (Vim's delete-word on Ctrl-W) is undoable.
      closed.push(tabs[index]);
      if (closed.length > MAX_CLOSED) closed.shift();
    },
    reopenTab() {
      const last = closed.pop();
      if (!last) return;
      const id = tab(last.id) ? freshId() : last.id;
      const reopened = { ...last, id, filename: unusedName(last.filename) };
      app.update((s) => ({ ...s, tabs: [...s.tabs, reopened] }));
      controller.activate(id);
    },
    activate(tabId) {
      if (!tab(tabId)) return;
      app.update((s) => (s.activeId === tabId ? s : { ...s, activeId: tabId, selection: null }));
      const fresh = !runs.get()[tabId] && tab(tabId)?.code.trim() !== '';
      if (fresh && app.get().runtimes !== null) loop.run(tabId);
    },
    cycleTab(offset) {
      const { tabs, activeId, screen, settingsOpen } = app.get();
      // The strip is the code tabs, then the Settings tab when it is open.
      const count = tabs.length + (settingsOpen ? 1 : 0);
      const index = screen === 'settings' ? tabs.length : tabs.findIndex((t) => t.id === activeId);
      const next = (index + offset + count) % count;
      if (next === tabs.length) controller.showScreen('settings');
      else {
        controller.activate(tabs[next].id);
        controller.showScreen('workspace');
      }
    },
    renameTab(tabId, filename) {
      const name = filename.trim();
      if (!CODE_EXTENSION.test(name) || /[/\\:]/.test(name)) return strings.tabs.badName;
      if (app.get().tabs.some((t) => t.id !== tabId && t.filename === name)) {
        return strings.tabs.nameTaken(name);
      }
      updateTab(tabId, (t) => ({ ...t, filename: name }));
      loop.run(tabId);
      return null;
    },
    setFolder(tabId, folder) {
      updateTab(tabId, (t) => ({ ...t, folder }));
      loop.run(tabId);
    },
    setTabEnv(tabId, env, envFile) {
      updateTab(tabId, (t) => ({ ...t, env, envFile }));
      loop.run(tabId);
    },
    setGlobalEnv(env) {
      app.update((s) => ({ ...s, globalEnv: env }));
      loop.run(app.get().activeId);
    },
    startRename(tabId) {
      app.update((s) => (s.renaming === tabId ? s : { ...s, renaming: tabId }));
    },
    async installMissing(tabId) {
      const names = runs.get()[tabId]?.missing ?? [];
      const runtime = tab(tabId)?.runtimeId ?? '';
      await packages.change('install', names, runtime, () => loop.run(tabId));
    },
    async openFolder(tabId) {
      const folder = await ipc.pickFolder();
      if (folder === null) return;
      updateTab(tabId, (t) => ({ ...t, folder }));
      const project = await ipc.projectRuntime(folder).catch(() => null);
      if (project) {
        const [asked, chosen] = project;
        if (chosen) {
          updateTab(tabId, (t) => ({ ...t, runtimeId: chosen.id, runtimePath: chosen.path }));
        } else app.update((s) => ({ ...s, notice: strings.project.notInstalled(asked) }));
      }
      loop.run(tabId);
    },
    async formatCode(tabId) {
      const current = tab(tabId);
      if (!current) return null;
      const values = settings.get();
      const options = {
        indentWidth: values['format.indentWidth'],
        useTabs: values['format.useTabs'],
        lineWidth: values['format.lineWidth'],
        semicolons: values['format.semicolons'],
        singleQuotes: values['format.singleQuotes'],
      };
      try {
        return await ipc.formatCode(
          current.code,
          current.filename,
          options,
          current.folder,
          values['format.useProjectFormatter'],
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        app.update((s) => ({ ...s, notice: strings.format.failed(message) }));
        return null;
      }
    },
  };
  return controller;
}
