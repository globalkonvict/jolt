// controller.test.ts: when code runs, and how results reach the stores.

import type { RunSpec, RunStart } from '@jolt/protocol/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotRecorded } from '../ipc/errors';
import { defaults } from '../settings/registry';
import { strings } from '../strings';
import { finished, num, runtime, value } from '../test/build';
import { fakeIpc } from '../test/fakeIpc';
import { AUTO_INSTALL_AFTER_MS, createController, REVEAL_AFTER_MS } from './controller';
import { newTab } from './session';

const tab = newTab('t1', 'scratch.ts', '1');

async function ready(ipc = fakeIpc()) {
  const controller = createController(ipc, { tabs: [tab], activeId: 't1' });
  await controller.init();
  return { controller, ipc };
}

/** Lets promise callbacks and the event batch timer run. */
async function settle() {
  await vi.advanceTimersByTimeAsync(20);
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('controller', () => {
  it('picks the first supported runtime and runs the tab', async () => {
    const tooOld = {
      ...runtime('bun', 'Bun'),
      support: { status: 'tooOld' as const, minimum: { major: 1, minor: 2, patch: 0 } },
    };
    const { controller, ipc } = await ready(fakeIpc({ runtimes: [tooOld, runtime()] }));
    expect(controller.app.get().tabs[0].runtimeId).toBe('node');
    expect(ipc.runs).toHaveLength(1);
    expect(ipc.runs[0].spec).toMatchObject({
      tab: 't1',
      code: '1',
      runtime: 'node',
      runtimePath: '/usr/bin/node',
    });
  });

  it('shows the results of a finished run', async () => {
    const { controller, ipc } = await ready();
    const [run] = ipc.runs;
    run.emit(value(run.runId, 1, num(1)), finished(run.runId));
    await settle();
    expect(controller.runs.get().t1.shown?.values.get(1)).toBeDefined();
  });

  it('runs after a pause in typing in live mode, and only on Run in manual mode', async () => {
    const { controller, ipc } = await ready();
    controller.edit('t1', '2');
    controller.edit('t1', '22');
    await vi.advanceTimersByTimeAsync(299);
    expect(ipc.runs).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(ipc.runs).toHaveLength(2);
    expect(ipc.runs[1].spec.code).toBe('22');
    const [, second] = ipc.runs;
    second.emit(finished(second.runId));
    await settle();
    controller.setMode('manual');
    controller.edit('t1', '3');
    await vi.advanceTimersByTimeAsync(1000);
    expect(ipc.runs).toHaveLength(2);
    // The shown results are from older code until the next run.
    expect(controller.runs.get().t1.stale).toBe(true);
    controller.run('t1');
    expect(ipc.runs).toHaveLength(3);
  });

  it('still runs an edit made just before a benchmark starts', async () => {
    const { controller, ipc } = await ready();
    controller.edit('t1', '2');
    controller.benchmark('t1', [
      { line: 1, endLine: 1, text: '1' },
      { line: 1, endLine: 1, text: '2' },
    ]);
    await vi.advanceTimersByTimeAsync(300);
    expect(ipc.runs.map((r) => [r.spec.tab, r.spec.instrument])).toEqual([
      ['t1', true],
      ['t1#bench', false],
      ['t1', true],
    ]);
    expect(ipc.runs[2].spec.code).toBe('2');
  });

  it('runs outdated code at once when switching back to live mode', async () => {
    const { controller, ipc } = await ready();
    ipc.runs[0].emit(finished(ipc.runs[0].runId));
    await settle();
    controller.setMode('manual');
    controller.setMode('live');
    expect(ipc.runs).toHaveLength(1); // nothing changed, so nothing to run
    controller.setMode('manual');
    controller.edit('t1', '3');
    controller.setMode('live');
    expect(ipc.runs).toHaveLength(2);
    expect(ipc.runs[1].spec.code).toBe('3');
  });

  it('never shows a late result from an older run', async () => {
    const { controller, ipc } = await ready();
    controller.run('t1');
    const [old, current] = ipc.runs;
    current.emit(value(current.runId, 1, num(2)), finished(current.runId));
    old.emit(value(old.runId, 1, num(1)), finished(old.runId));
    await settle();
    expect(controller.runs.get().t1.shown?.values.get(1)?.values).toEqual([num(2)]);
  });

  it('reveals a slow run after a moment', async () => {
    const { controller, ipc } = await ready();
    const [run] = ipc.runs;
    run.emit(value(run.runId, 1, num(1)));
    await settle();
    expect(controller.runs.get().t1.shown).toBeNull();
    await vi.advanceTimersByTimeAsync(REVEAL_AFTER_MS);
    expect(controller.runs.get().t1.shown?.status).toBe('starting');
  });

  it('says plainly when there is no runtime, or no recording', async () => {
    const none = await ready(fakeIpc({ runtimes: [] }));
    expect(none.controller.app.get().notice).toBe(strings.status.noRuntime);
    const unrecorded = await ready(fakeIpc({ answer: () => new NotRecorded() }));
    await settle();
    expect(unrecorded.controller.app.get().notice).toBe(strings.status.notRecorded);
    const broken = await ready(fakeIpc({ answer: () => new Error('runtime vanished') }));
    await settle();
    expect(broken.controller.app.get().notice).toBe(strings.status.runFailed('runtime vanished'));
  });

  it('stops, expands in the shown run, and re-runs on a runtime switch', async () => {
    const { controller, ipc } = await ready(
      fakeIpc({ runtimes: [runtime(), runtime('deno', 'Deno')] }),
    );
    controller.expand('t1', 3);
    expect(ipc.calls).toEqual([]);
    const [run] = ipc.runs;
    run.emit(finished(run.runId));
    await settle();
    controller.expand('t1', 3);
    controller.stop('t1');
    expect(ipc.calls).toEqual([`expand t1 ${run.runId} 3`, 'stop t1']);
    controller.setRuntime('t1', '/usr/bin/deno');
    expect(ipc.runs.at(-1)?.spec.runtime).toBe('deno');
  });

  it('toggles logpoints and moves them, and the selection, with edits', async () => {
    const { controller, ipc } = await ready();
    controller.toggleLogpoint('t1', 3);
    controller.toggleLogpoint('t1', 1);
    expect(controller.app.get().tabs[0].logpoints).toEqual([1, 3]);
    expect(ipc.runs.at(-1)?.spec.logpoints).toEqual([1, 3]);
    controller.select('t1', 3);
    expect(controller.app.get()).toMatchObject({ panel: 'inspector', panelOpen: true });
    controller.remapLines('t1', (line) => (line === 1 ? null : line + 1));
    expect(controller.app.get().tabs[0].logpoints).toEqual([4]);
    expect(controller.app.get().selection).toEqual({ tab: 't1', line: 4 });
    controller.remapLines('t1', () => null);
    expect(controller.app.get().selection).toBeNull();
  });

  it('opens, cycles, renames, closes and reopens tabs, always leaving one', async () => {
    const { controller, ipc } = await ready();
    const second = controller.newTab('2', 'two.js');
    expect(controller.app.get().activeId).toBe(second);
    expect(ipc.runs.at(-1)?.spec).toMatchObject({ tab: second, filename: 'two.js' });
    const blank = controller.newTab();
    const names = () => controller.app.get().tabs.map((t) => t.filename);
    expect(names()).toEqual(['scratch.ts', 'two.js', 'scratch-2.ts']);
    // A name already open (a snippet opened twice) gets a number.
    const again = controller.newTab('3', 'two.js');
    expect(controller.app.get().tabs.find((t) => t.id === again)?.filename).toBe('two-2.js');
    controller.closeTab(again);
    controller.cycleTab(1);
    expect(controller.app.get().activeId).toBe('t1');
    expect(controller.renameTab(second, 'scratch.ts')).toBe(strings.tabs.nameTaken('scratch.ts'));
    expect(controller.renameTab(second, 'a/b.ts')).toBe(strings.tabs.badName);
    expect(controller.renameTab(second, 'notes.txt')).toBe(strings.tabs.badName);
    expect(controller.renameTab(second, ' renamed.tsx ')).toBeNull();
    controller.closeTab('t1');
    expect(ipc.calls).toContain('close t1');
    expect(controller.app.get().activeId).toBe(second);
    controller.closeTab(second);
    controller.closeTab(blank);
    expect(controller.app.get().tabs).toHaveLength(1);
    expect(controller.app.get().tabs[0].code).toBe('');
    controller.reopenTab();
    controller.reopenTab();
    expect(names()).toEqual(['scratch.ts', 'scratch-2.ts', 'renamed.tsx']);
    expect(controller.app.get().activeId).toBe(second);
    expect(ipc.runs.at(-1)?.spec).toMatchObject({ tab: second, code: '2' });
  });

  it('keeps Settings as one tab after the code tabs: shown, left, cycled through and closed', async () => {
    const { controller } = await ready();
    const state = () => controller.app.get();
    controller.showScreen('settings');
    controller.showScreen('settings');
    expect(state()).toMatchObject({ screen: 'settings', settingsOpen: true });
    // Going back to the code is switching tabs: Settings stays open.
    controller.showScreen('workspace');
    expect(state()).toMatchObject({ screen: 'workspace', settingsOpen: true });
    // Ctrl+Tab goes along the strip: the code tabs, then Settings, then round again.
    const second = controller.newTab('2');
    controller.cycleTab(1);
    expect(state()).toMatchObject({ screen: 'settings', activeId: second });
    controller.cycleTab(1);
    expect(state()).toMatchObject({ screen: 'workspace', activeId: 't1' });
    controller.cycleTab(-1);
    expect(state().screen).toBe('settings');
    // Closing it goes back to the code tab it was over, and leaves every code tab open.
    controller.closeSettings();
    expect(state()).toMatchObject({ screen: 'workspace', settingsOpen: false, activeId: 't1' });
    expect(state().tabs.map((t) => t.id)).toEqual(['t1', second]);
    controller.cycleTab(1);
    controller.cycleTab(1);
    expect(state()).toMatchObject({ screen: 'workspace', activeId: 't1' });
  });

  it('runs a tab when it is first shown, and not again', async () => {
    const ipc = fakeIpc();
    const controller = createController(ipc, {
      tabs: [newTab('a', 'a.ts', '1'), newTab('b', 'b.ts', '2')],
      activeId: 'a',
    });
    await controller.init();
    controller.activate('b');
    controller.activate('a');
    controller.activate('b');
    expect(ipc.runs.map((r) => r.spec.tab)).toEqual(['a', 'b']);
  });

  it('runs in the project folder with global, file and tab variables, the tab winning', async () => {
    const { controller, ipc } = await ready();
    ipc.readEnvFile = async () => 'FROM_FILE=1\nSHARED=file\nKEY="-----BEGIN\n';
    controller.setGlobalEnv([
      ['GLOBAL', '1'],
      ['SHARED', 'global'],
    ]);
    controller.setFolder('t1', '/work/project');
    controller.setTabEnv('t1', [['SHARED', 'tab']], '/work/project/.env');
    await settle();
    expect(ipc.runs.at(-1)?.spec).toMatchObject({
      folder: '/work/project',
      env: [
        ['GLOBAL', '1'],
        ['SHARED', 'tab'],
        ['FROM_FILE', '1'],
      ],
    });
    // A value over several lines is not read; the notice says which line was skipped.
    expect(controller.app.get().notice).toBe(strings.env.fileBadLines('/work/project/.env', [3]));
  });

  it('never sends a run that a newer one overtook while its .env file was read', async () => {
    const { controller, ipc } = await ready();
    let release: (text: string) => void = () => {};
    ipc.readEnvFile = () => new Promise((resolve) => (release = resolve));
    controller.setTabEnv('t1', [], '/p/.env');
    const slow = release;
    ipc.readEnvFile = async () => 'A=new';
    controller.run('t1');
    await settle();
    slow('A=old');
    await settle();
    const sent = ipc.runs.slice(1).map((r) => r.spec.env);
    expect(sent).toEqual([[['A', 'new']]]);
  });

  it('never starts a run whose .env file was still being read when the tab was stopped or closed', async () => {
    const { controller, ipc } = await ready();
    const releases: ((text: string) => void)[] = [];
    ipc.readEnvFile = () => new Promise((resolve) => releases.push(resolve));
    controller.setTabEnv('t1', [], '/p/.env');
    await settle();
    controller.stop('t1');
    controller.run('t1');
    await settle();
    controller.closeTab('t1');
    for (const release of releases) release('A=1');
    await settle();
    // Only the first run, from `ready`, reached the backend.
    expect(ipc.runs.filter((r) => r.spec.tab === 't1')).toHaveLength(1);
  });

  it('says what to do when a .env file cannot be read', async () => {
    const { controller, ipc } = await ready();
    ipc.readEnvFile = () => Promise.reject('gone');
    controller.setTabEnv('t1', [], '/p/.env');
    await settle();
    expect(controller.app.get().notice).toBe(
      strings.status.runFailed(strings.env.fileFailed('/p/.env', 'gone')),
    );
  });

  it('picks the preferred runtime for new tabs and replaces a runtime that is gone', async () => {
    const ipc = fakeIpc({ runtimes: [runtime(), runtime('deno', 'Deno')] });
    const stored = { ...newTab('a', 'a.ts', '1'), runtimeId: 'bun' };
    const controller = createController(
      ipc,
      { tabs: [stored], activeId: 'a' },
      { settings: { ...defaults(), 'runtimes.preferred': 'deno' } },
    );
    await controller.init();
    expect(controller.app.get().tabs[0].runtimeId).toBe('deno');
    controller.newTab();
    expect(controller.app.get().tabs[1].runtimeId).toBe('deno');
  });

  it('shows and toggles the bottom panel', async () => {
    const { controller } = await ready();
    controller.showPanel();
    expect(controller.app.get().panelOpen).toBe(true);
    controller.showPanel();
    expect(controller.app.get().panelOpen).toBe(false);
    controller.showPanel('inspector');
    expect(controller.app.get()).toMatchObject({ panel: 'inspector', panelOpen: true });
  });

  it('offers packages a run is missing, installs them, and runs again', async () => {
    let missing = ['zod'];
    const answer = (_spec: RunSpec, runId: number): RunStart => ({
      status: 'started',
      runId,
      warnings: [],
      missingPackages: missing,
    });
    const { controller, ipc } = await ready(fakeIpc({ answer }));
    await settle();
    expect(controller.runs.get().t1.missing).toEqual(['zod']);
    missing = [];
    const installing = controller.installMissing('t1');
    expect(controller.packages.state.get().busy).toBe(strings.packages.busy('install', ['zod']));
    await vi.runAllTimersAsync();
    await installing;
    expect(await ipc.packages()).toMatchObject([{ name: 'zod' }]);
    expect(ipc.runs).toHaveLength(2);
    expect(controller.runs.get().t1.missing).toEqual([]);
    expect(controller.packages.state.get()).toMatchObject({ busy: null, error: null });
  });

  it('installs missing packages once the code settles when automatic installs are on', async () => {
    const ipc = fakeIpc({
      answer: (_spec, runId) => ({
        status: 'started',
        runId,
        warnings: [],
        missingPackages: runId <= 101 ? ['zod'] : [],
      }),
    });
    const controller = createController(
      ipc,
      { tabs: [tab], activeId: 't1' },
      { settings: { ...defaults(), 'packages.autoInstall': true } },
    );
    await controller.init();
    await settle();
    // Typing on within the wait means the name may be half-typed: nothing is installed.
    controller.edit('t1', '12');
    await vi.advanceTimersByTimeAsync(AUTO_INSTALL_AFTER_MS);
    expect(await ipc.packages()).toEqual([]);
    await vi.runAllTimersAsync();
    expect(await ipc.packages()).toMatchObject([{ name: 'zod' }]);
  });

  it('keeps the message of a failed install for the panel', async () => {
    const { controller, ipc } = await ready();
    ipc.changePackages = async () => {
      throw new Error('npm ERR! 404 Not Found - zzz-not-a-package');
    };
    expect(await controller.packages.change('install', ['zzz-not-a-package'], 'node')).toBe(false);
    expect(controller.packages.state.get()).toMatchObject({
      busy: null,
      error: 'npm ERR! 404 Not Found - zzz-not-a-package',
    });
  });

  it('shows onboarding while no supported runtime is found, and the code once one is', async () => {
    const ipc = fakeIpc({ runtimes: [] });
    const { controller } = await ready(ipc);
    expect(controller.app.get().screen).toBe('onboarding');
    // Settings are open to set a runtime path; leaving them goes back to onboarding.
    controller.showScreen('settings');
    controller.showScreen('workspace');
    expect(controller.app.get().screen).toBe('onboarding');
    ipc.runtimes = async () => [runtime()];
    await controller.init();
    expect(controller.app.get().screen).toBe('workspace');
    expect(controller.app.get().tabs[0].runtimeId).toBe('node');
    expect(ipc.runs).toHaveLength(1);
  });

  it('runs a project folder on the exact install its version file asks for', async () => {
    const newer = { ...runtime(), path: '/nvm/24/bin/node' };
    const asked = {
      ...runtime(),
      version: { major: 22, minor: 12, patch: 0 },
      path: '/nvm/22/bin/node',
    };
    const { controller, ipc } = await ready(fakeIpc({ runtimes: [newer, asked] }));
    expect(ipc.runs.at(-1)?.spec.runtimePath).toBe('/nvm/24/bin/node');
    ipc.pickFolder = async () => '/work/app';
    ipc.projectRuntime = async () => [{ runtime: 'node', range: '22', source: '.nvmrc' }, asked];
    await controller.openFolder('t1');
    expect(ipc.runs.at(-1)?.spec).toMatchObject({
      folder: '/work/app',
      runtimePath: '/nvm/22/bin/node',
    });
    controller.setRuntime('t1', '/nvm/24/bin/node');
    expect(ipc.runs.at(-1)?.spec.runtimePath).toBe('/nvm/24/bin/node');
  });

  it('compares runtimes side by side: runs, stops and closes every one, and ends cleanly', async () => {
    const runtimes = [runtime(), runtime('bun', 'Bun'), runtime('deno', 'Deno')];
    const { controller, ipc } = await ready(fakeIpc({ runtimes }));
    const before = ipc.runs.length;
    // The tab's own runtime and duplicates are ignored; three runtimes at most.
    controller.setCompare('t1', ['/usr/bin/node', '/usr/bin/bun', '/usr/bin/bun', '/usr/bin/deno']);
    expect(controller.app.get().tabs[0].compare).toEqual(['/usr/bin/bun', '/usr/bin/deno']);
    await settle();
    expect(ipc.runs.slice(before).map((r) => [r.spec.tab, r.spec.runtime])).toEqual([
      ['t1', 'node'],
      ['t1@/usr/bin/bun', 'bun'],
      ['t1@/usr/bin/deno', 'deno'],
    ]);
    // Each runtime's events land in its own run, under its own key.
    const bun = ipc.runs[before + 1];
    bun.emit(value(bun.runId, 1, num(2)), finished(bun.runId));
    await settle();
    expect(controller.runs.get()['t1@/usr/bin/bun']?.shown?.values.get(1)?.values).toEqual([
      num(2),
    ]);
    expect(controller.runs.get().t1?.shown?.values.get(1)).toBeUndefined();

    controller.stop('t1');
    expect(ipc.calls.filter((c) => c.startsWith('stop'))).toEqual([
      'stop t1',
      'stop t1@/usr/bin/bun',
      'stop t1@/usr/bin/deno',
    ]);
    controller.setCompare('t1', ['/usr/bin/bun']);
    expect(ipc.calls).toContain('close t1@/usr/bin/deno');
    expect(controller.runs.get()['t1@/usr/bin/deno']).toBeUndefined();
    controller.closeTab('t1');
    expect(ipc.calls).toContain('close t1@/usr/bin/bun');
    expect(Object.keys(controller.runs.get()).some((k) => k.startsWith('t1@'))).toBe(false);
  });

  it('leaves a compared runtime that is no longer found out of the comparison, and says so', async () => {
    const ipc = fakeIpc({ runtimes: [runtime()] });
    const controller = createController(ipc, {
      tabs: [{ ...tab, compare: ['/usr/bin/bun'] }],
      activeId: 't1',
    });
    await controller.init();
    expect(controller.app.get().tabs[0].compare).toEqual([]);
    expect(controller.app.get().notice).toBe(strings.compare.removed);
  });
});
