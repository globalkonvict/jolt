// keyboard.ts: who owns a key press inside the terminal, and the terminal's toggle.
//
// Why it exists: shortcuts run from a capture-phase listener before any
// element sees the key (`commands/useCommands.ts`). Inside the terminal that
// would steal the shell's keys: on Windows and Linux, Mod is Ctrl, so Ctrl+W,
// Ctrl+K, Ctrl+R and the rest belong to the shell there. Only the toggle
// (the way out, WCAG 2.1.2), the palette's Mod-Shift-p and, on macOS, Cmd
// shortcuts (a shell never gets Cmd) stay with the app.
// Talks to: the controller and the editor view. Used by the command registry,
// `useCommands` and the bottom panel.

import type { EditorView } from '@codemirror/view';
import type { Controller } from '../state/controller';

/** The terminal toggle's shortcut: Ctrl+` on every platform, as in VS Code. */
export const TERMINAL_KEY = 'Ctrl-`';

/** The terminal's tab panel: its toolbar and the terminal itself. */
export const TERMINAL_PANEL_ID = 'panel-terminal';

/** The element xterm.js draws in; keys pressed inside it go to the shell. */
export const TERMINAL_HOST_ID = 'terminal-host';

/** The palette's first shortcut, which works everywhere so every command stays reachable. */
const PALETTE_KEY = 'Mod-Shift-p';

/**
 * Whether a shortcut pressed inside the terminal runs as an app command; otherwise it goes to the shell.
 * @param shortcut the matched shortcut, in CodeMirror's notation
 * @param mac whether Mod means Cmd
 */
export function appKeyInTerminal(shortcut: string, mac: boolean): boolean {
  if (shortcut === TERMINAL_KEY || shortcut === PALETTE_KEY) return true;
  return mac && shortcut.split('-').slice(0, -1).includes('Mod');
}

/**
 * Whether a key's target is inside the terminal, where the shell gets the keys.
 * @param target the key event's target
 */
export function inShell(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`#${TERMINAL_HOST_ID}`) !== null;
}

/**
 * The toggle: with the terminal shown and focused, hides the panel and gives the keyboard
 * back to the code; otherwise shows the terminal and puts the keyboard in it.
 * @param controller the window's state and actions
 * @param view the editor, which takes the keyboard back
 */
export function toggleTerminal(controller: Controller, view: EditorView | null): void {
  const { screen, panel, panelOpen } = controller.app.get();
  const focused = document.activeElement?.closest(`#${TERMINAL_PANEL_ID}`) != null;
  if (screen === 'workspace' && panelOpen && panel === 'terminal' && focused) {
    controller.showPanel();
    view?.focus();
    return;
  }
  controller.showScreen('workspace');
  controller.showPanel('terminal');
  // After the panel renders and any sheet has handed focus back.
  requestAnimationFrame(focusTerminal);
}

/** Puts the keyboard in xterm.js's input; before xterm.js has loaded, on its host, which passes it on. */
function focusTerminal(): void {
  const host = document.getElementById(TERMINAL_HOST_ID);
  (host?.querySelector<HTMLElement>('.xterm-helper-textarea') ?? host)?.focus();
}
