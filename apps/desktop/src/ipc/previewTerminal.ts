// previewTerminal.ts: the terminal panel's stand-in in the browser preview.
//
// Why it exists: a browser cannot start a shell, but the terminal panel must
// still be designed and tested there (BUILD_BRIEF section 4.3). Until the
// panel has a stand-in to talk to, the preview finds no shells, so the panel
// says the terminal needs the desktop app.
// Talks to: nothing. Used by `preview.ts`.

import type { Ipc } from './types';

/** The parts of `Ipc` this module provides. */
export type TerminalIpc = Pick<
  Ipc,
  'terminalShells' | 'terminalOpen' | 'terminalWrite' | 'terminalResize' | 'terminalClose'
>;

/** The preview's terminal: no shells, so nothing can start. */
export function previewTerminal(): TerminalIpc {
  return {
    terminalShells: async () => [],
    terminalOpen: async () => {
      throw new Error('The terminal runs shells in the desktop app only.');
    },
    terminalWrite: async () => {},
    terminalResize: async () => {},
    terminalClose: async () => {},
  };
}
