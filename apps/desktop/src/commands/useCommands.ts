// useCommands.ts: runs commands from shortcuts, the palette and the native menu.
//
// Why it exists: ADR 0023. One capture-phase key listener on the window runs
// every registered shortcut before the editor sees the key, so shortcuts work
// the same inside the editor and out, except in the terminal, where the shell
// keeps most keys (`terminal/keyboard.ts`). In the desktop app the native menu
// bar is built from the same registry.
// Talks to: `registry.ts`, `keys.ts`, `menu.ts` (desktop only), `terminal/keyboard.ts`.

import { useCallback, useEffect, useRef } from 'react';
import { appKeyInTerminal, inShell } from '../terminal/keyboard';
import { IS_MAC, matches } from './keys';
import {
  COMMAND_IDS,
  COMMANDS,
  type Command,
  type CommandContext,
  type CommandId,
  isEnabled,
} from './registry';

/** Where a command was started from. */
export type CommandSource = 'key' | 'menu' | 'palette';

/** A key press and a menu click this close together are one action, not two. */
const SAME_ACTION_MS = 150;

/**
 * Listens for shortcuts and, when `menu` is true, builds the native menu.
 * Returns a function that runs a command in the current context.
 * @param context the window, active tab and editor; null while there is no tab
 * @param menu whether to build the native menu (the desktop app)
 */
export function useCommands(
  context: CommandContext | null,
  menu: boolean,
): (id: CommandId, source: CommandSource) => void {
  const current = useRef(context);
  current.current = context;
  const last = useRef({ id: '', source: '', at: 0 });

  const run = useCallback((id: CommandId, source: CommandSource) => {
    const ctx = current.current;
    if (!ctx || !isEnabled(id, ctx)) return;
    // On some platforms a menu accelerator reaches the page as a key press too.
    const now = performance.now();
    const before = last.current;
    last.current = { id, source, at: now };
    if (before.id === id && before.source !== source && now - before.at < SAME_ACTION_MS) return;
    COMMANDS[id].run(ctx);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A sheet is modal: its keys are its own (Cmd/Ctrl+Enter saves there, not runs).
      if (event.target instanceof Element && event.target.closest('dialog')) return;
      for (const id of COMMAND_IDS) {
        const key = keysOf(id).find((k) => matches(event, k));
        if (key === undefined) continue;
        if (!current.current) return;
        // In the terminal most shortcuts belong to the shell (Ctrl+W, Ctrl+R, Ctrl+K…).
        if (inShell(event.target) && !appKeyInTerminal(key, IS_MAC)) return;
        event.preventDefault();
        event.stopPropagation();
        run(id, 'key');
        return;
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [run]);

  useEffect(() => {
    if (!menu) return;
    void import('./menu').then(({ buildMenu }) => buildMenu((id) => run(id, 'menu')));
  }, [menu, run]);

  return run;
}

/** A command's shortcuts; none for most. */
export function keysOf(id: CommandId): readonly string[] {
  const command: Command = COMMANDS[id];
  return command.keys ?? [];
}
