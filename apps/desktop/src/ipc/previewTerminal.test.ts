// previewTerminal.test.ts: the preview's terminal says what it is, echoes, and never fakes output.

import type { TerminalEvent } from '@jolt/protocol/ipc';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { previewTerminal } from './previewTerminal';

const spec = { shell: '', cwd: null, cols: 80, rows: 24 };

describe('previewTerminal', () => {
  it('offers one shell, named as the preview', async () => {
    const shells = await previewTerminal().terminalShells();
    expect(shells).toEqual([
      { name: strings.terminal.preview.shell, path: 'preview', default: true },
    ]);
  });

  it('prints the banner, echoes typing, handles Backspace, and on Enter says what would run', async () => {
    const terminal = previewTerminal();
    const events: TerminalEvent[] = [];
    const id = await terminal.terminalOpen(spec, (event) => events.push(event));
    await new Promise((resolve) => setTimeout(resolve));
    await terminal.terminalWrite(id, 'echo hiX');
    await terminal.terminalWrite(id, '\x7f');
    await terminal.terminalWrite(id, '\x1b[A');
    await terminal.terminalWrite(id, '\r');
    await terminal.terminalWrite(id, '\r');
    const text = events.map((e) => (e.kind === 'output' ? e.data : '')).join('');
    for (const line of strings.terminal.preview.banner) expect(text).toContain(line);
    expect(text).toContain('echo hiX\b \b\r\n');
    expect(text).toContain(`${strings.terminal.preview.wouldRun('echo hi')}\r\n$ \r\n$ `);
    expect(text).not.toContain('[A');
  });

  it('forgets a closed terminal', async () => {
    const terminal = previewTerminal();
    const events: TerminalEvent[] = [];
    const id = await terminal.terminalOpen(spec, (event) => events.push(event));
    await terminal.terminalClose(id);
    await new Promise((resolve) => setTimeout(resolve));
    await terminal.terminalWrite(id, 'ls\r');
    expect(events).toEqual([]);
  });
});
