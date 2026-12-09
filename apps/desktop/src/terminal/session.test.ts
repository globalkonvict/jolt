// session.test.ts: a shell is closed once it exits, replaced or the panel goes, and a replaced
// shell's late output never shows. xterm.js is a stand-in here: jsdom has no layout or canvas.

import type { TerminalEvent, TerminalSpec } from '@jolt/protocol/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaults } from '../settings/registry';
import { createStore } from '../state/store';
import { fakeIpc } from '../test/fakeIpc';
import { openTerminal, type TerminalStatus } from './session';

const drawn = vi.hoisted(() => ({ written: [] as string[], type: (_data: string) => {} }));

vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    static strings = {};
    cols = 80;
    rows = 24;
    options = {};
    onData(handler: (data: string) => void) {
      drawn.type = handler;
    }
    onResize() {}
    loadAddon() {}
    open() {}
    reset() {
      drawn.written = [];
    }
    write(data: string) {
      drawn.written.push(data);
    }
    clear() {}
    focus() {}
    dispose() {}
  },
}));
vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class {
    fit() {}
  },
}));
vi.mock('@xterm/xterm/css/xterm.css', () => ({}));

/** A backend that records what the session asks of it and lets the test send events. */
function backend() {
  const ipc = fakeIpc();
  const shells: { spec: TerminalSpec; emit: (event: TerminalEvent) => void }[] = [];
  const closed: number[] = [];
  const writes: [number, string][] = [];
  ipc.terminalOpen = async (spec, onEvent) => shells.push({ spec, emit: onEvent });
  ipc.terminalClose = async (id) => void closed.push(id);
  ipc.terminalWrite = async (id, data) => void writes.push([id, data]);
  return { ipc, shells, closed, writes };
}

async function open() {
  const { ipc, ...seen } = backend();
  const statuses: TerminalStatus[] = [];
  const restarts: number[] = [];
  const host = document.createElement('div');
  Object.defineProperties(host, { clientWidth: { value: 600 }, clientHeight: { value: 300 } });
  const session = await openTerminal(host, ipc, createStore(defaults()), {
    onStatus: (status) => statuses.push(status),
    onRestart: () => restarts.push(1),
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return { session, statuses, restarts, settle, ...seen };
}

beforeEach(() => {
  // Reports a size at once, as a shown panel would.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      report: () => void;
      constructor(report: () => void) {
        this.report = report;
      }
      observe() {
        this.report();
      }
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('openTerminal', () => {
  it('closes a shell that exits, then sends nothing to it, and Enter asks for a restart', async () => {
    const { session, shells, closed, writes, statuses, restarts, settle } = await open();
    session.start('', '/work');
    await settle();
    expect(shells[0].spec).toEqual({ shell: '', cwd: '/work', cols: 80, rows: 24 });
    drawn.type('ls\r');
    expect(writes).toEqual([[1, 'ls\r']]);
    shells[0].emit({ kind: 'exit', code: 0 });
    expect(closed).toEqual([1]);
    expect(statuses.at(-1)).toEqual({ kind: 'ended', code: 0 });
    drawn.type('x');
    drawn.type('\r');
    expect(writes).toHaveLength(1);
    expect(restarts).toHaveLength(1);
  });

  it('closes a shell that exits before its id arrives', async () => {
    const { session, shells, closed, statuses, settle } = await open();
    session.start('', null);
    shells[0].emit({ kind: 'exit', code: 1 });
    await settle();
    expect(closed).toEqual([1]);
    expect(statuses.at(-1)).toEqual({ kind: 'ended', code: 1 });
  });

  it('closes the shell it replaces, drops that shell’s late output, and closes on dispose', async () => {
    const { session, shells, closed, settle } = await open();
    session.start('', null);
    await settle();
    shells[0].emit({ kind: 'output', data: 'first' });
    session.start('/bin/bash', null);
    await settle();
    expect(closed).toEqual([1]);
    shells[0].emit({ kind: 'output', data: 'late' });
    shells[1].emit({ kind: 'output', data: 'second' });
    expect(drawn.written).toEqual(['second']);
    session.dispose();
    expect(closed).toEqual([1, 2]);
  });
});
