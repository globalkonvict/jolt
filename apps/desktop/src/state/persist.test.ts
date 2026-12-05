// persist.test.ts: stored files load at start, and changes are saved after a pause.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../ipc/storedFiles';
import { strings } from '../strings';
import { fakeIpc } from '../test/fakeIpc';
import { createController } from './controller';
import { autosave, loadStored, SAVE_AFTER_MS } from './persist';
import { newTab } from './session';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('persist', () => {
  it('loads what was saved, with a notice for bad settings', async () => {
    const storage = memoryStorage();
    storage.setItem('jolt-file:settings.json', '{"run.mode":"manual","editor.tabWidth":"x"}');
    storage.setItem('jolt-file:env.json', 'API=1\n');
    storage.setItem(
      'jolt-file:session.json',
      JSON.stringify({ activeId: 'a', tabs: [newTab('a', 'a.ts', '1')] }),
    );
    const stored = await loadStored(fakeIpc({ storage }));
    expect(stored.settings['run.mode']).toBe('manual');
    expect(stored.globalEnv).toEqual([['API', '1']]);
    expect(stored.session?.activeId).toBe('a');
    expect(stored.notice).toBe(strings.settings.invalid(['editor.tabWidth']));
  });

  it('keeps a session.json it cannot fully restore before anything replaces it', async () => {
    const storage = memoryStorage();
    const text = '{"activeId": "a", "tabs": [{"id": "a", "filename": "a.ts", "code": "1"},]}';
    storage.setItem('jolt-file:session.json', text);
    const stored = await loadStored(fakeIpc({ storage }));
    expect(stored.session).toBeNull();
    expect(stored.notice).toBe(strings.tabs.sessionKept);
    expect(storage.getItem('jolt-file:session.unreadable.json')).toBe(text);
    // One good tab and one broken one: the good one comes back, the file is still kept.
    const partly = JSON.stringify({ tabs: [newTab('a', 'a.ts', '1'), { id: 'b' }] });
    storage.setItem('jolt-file:session.json', partly);
    expect((await loadStored(fakeIpc({ storage }))).session?.tabs).toHaveLength(1);
    expect(storage.getItem('jolt-file:session.unreadable.json')).toBe(partly);
    storage.setItem('jolt-file:session.json', JSON.stringify({ tabs: [newTab('a', 'a.ts')] }));
    expect((await loadStored(fakeIpc({ storage }))).notice).toBeNull();
  });

  it('saves each file once after a pause, and only when its state changed', async () => {
    const storage = memoryStorage();
    const ipc = fakeIpc({ storage });
    const saves = vi.spyOn(ipc, 'saveFile');
    const controller = createController(ipc, { tabs: [newTab('a', 'a.ts', '1')], activeId: 'a' });
    const stop = autosave(ipc, controller, { keep: 1 });
    controller.app.update((s) => ({ ...s, notice: 'unrelated' }));
    controller.edit('a', '12');
    controller.edit('a', '123');
    controller.setSetting('editor.fontSize', 16);
    await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS - 1);
    expect(saves).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(saves.mock.calls.map(([name]) => name).sort()).toEqual([
      'session.json',
      'settings.json',
    ]);
    expect(JSON.parse(storage.getItem('jolt-file:settings.json') ?? '')).toEqual({
      'editor.fontSize': 16,
      keep: 1,
    });
    expect(storage.getItem('jolt-file:session.json')).toContain('"code": "123"');
    controller.setGlobalEnv([['A', 'b c']]);
    stop(); // writes at once, without waiting
    expect(storage.getItem('jolt-file:env.json')).toBe('A="b c"\n');
  });

  it('never saves over a file it could not read, and says so', async () => {
    const storage = memoryStorage();
    storage.setItem('jolt-file:session.json', '{"tabs": []}');
    const ipc = fakeIpc({ storage });
    const load = ipc.loadFile.bind(ipc);
    ipc.loadFile = (name) => (name === 'session.json' ? Promise.reject('locked') : load(name));
    const stored = await loadStored(ipc);
    expect(stored.session).toBeNull();
    expect(stored.unreadable).toEqual(['session.json']);
    expect(stored.notice).toBe(strings.settings.readFailed('session.json', 'locked'));
    const controller = createController(ipc, { tabs: [newTab('a', 'a.ts')], activeId: 'a' });
    const stop = autosave(ipc, controller, {}, stored.unreadable);
    controller.edit('a', 'new');
    controller.setSetting('editor.vim', true);
    stop();
    expect(storage.getItem('jolt-file:session.json')).toBe('{"tabs": []}');
    expect(storage.getItem('jolt-file:settings.json')).toContain('editor.vim');
  });

  it('shows a notice when a save fails', async () => {
    const ipc = fakeIpc();
    ipc.saveFile = () => Promise.reject(new Error('disk full'));
    const controller = createController(ipc, { tabs: [newTab('a', 'a.ts')], activeId: 'a' });
    autosave(ipc, controller, {});
    controller.setSetting('editor.vim', true);
    await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS);
    expect(controller.app.get().notice).toBe(strings.settings.saveFailed('Error: disk full'));
  });
});
