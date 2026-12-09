// previewTerminal.ts: the terminal panel's stand-in in the browser preview.
//
// Why it exists: a browser cannot start a shell, but the terminal panel must
// still be designed and tested there (BUILD_BRIEF section 4.3). The stand-in
// offers one shell, named so it is plainly the preview, says so when it opens,
// and echoes what is typed. On Enter it says the desktop app would run the
// line; it never makes up a command's output (said plainly, never faked).
// Talks to: nothing. Used by `preview.ts` and the tests' `fakeIpc`.

import type { TerminalEvent } from '@jolt/protocol/ipc';
import { strings } from '../strings';
import type { Ipc } from './types';

/** The parts of `Ipc` this module provides. */
export type TerminalIpc = Pick<
  Ipc,
  'terminalShells' | 'terminalOpen' | 'terminalWrite' | 'terminalResize' | 'terminalClose'
>;

const PROMPT = '$ ';

/** The preview's terminal: one pretend shell per open, which runs nothing. */
export function previewTerminal(): TerminalIpc {
  const open = new Map<number, { line: string; emit: (data: string) => void }>();
  let next = 1;
  const { preview } = strings.terminal;
  return {
    terminalShells: async () => [{ name: preview.shell, path: 'preview', default: true }],
    async terminalOpen(_spec, onEvent: (event: TerminalEvent) => void) {
      const id = next++;
      const emit = (data: string) => onEvent({ kind: 'output', data });
      open.set(id, { line: '', emit });
      // Like a real shell, the first output comes after the id.
      setTimeout(() => open.has(id) && emit(`${preview.banner.join('\r\n')}\r\n\r\n${PROMPT}`));
      return id;
    },
    async terminalWrite(id, data) {
      const session = open.get(id);
      // Arrow keys and other escape sequences have no line editor to go to here.
      if (!session || data.startsWith('\x1b')) return;
      for (const char of data) {
        if (char === '\r') {
          const command = session.line.trim();
          session.line = '';
          session.emit(`\r\n${command ? `${preview.wouldRun(command)}\r\n` : ''}${PROMPT}`);
        } else if (char === '\x7f' || char === '\b') {
          if (session.line === '') continue;
          session.line = [...session.line].slice(0, -1).join('');
          session.emit('\b \b');
        } else if (char >= ' ') {
          session.line += char;
          session.emit(char);
        }
      }
    },
    terminalResize: async () => {},
    async terminalClose(id) {
      open.delete(id);
    },
  };
}
