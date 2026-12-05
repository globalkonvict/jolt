// menu.test.ts: the native menu bar built from the command registry.
//
// Why it exists: the menu is built only inside Tauri, which no automated test
// drives on macOS (ADR 0019). This checks what `buildMenu` hands Tauri's menu
// API: every command with a menu appears once, under its menu, with its
// shortcut, and runs the command. The platform here is not macOS.

import { describe, expect, it, vi } from 'vitest';
import { strings } from '../strings';
import { accelerator } from './keys';
import { COMMAND_IDS, COMMANDS, type CommandId, MENUS } from './registry';
import { keysOf } from './useCommands';

interface Item {
  id?: string;
  text?: string;
  accelerator?: string;
  action?: () => void;
  item?: unknown;
}
const submenus: { text: string; items: Item[] }[] = [];
const setAsAppMenu = vi.fn();
vi.mock('@tauri-apps/api/menu', () => ({
  Submenu: { new: async (options: { text: string; items: Item[] }) => submenus.push(options) },
  Menu: { new: async () => ({ setAsAppMenu }) },
}));

describe('buildMenu', () => {
  it('puts every command with a menu under it once, with its shortcut, and runs it', async () => {
    // The shared test setup replaces the menu module; this test wants the real one.
    const { buildMenu } = await vi.importActual<typeof import('./menu')>('./menu');
    const run = vi.fn();
    await buildMenu(run);
    expect(setAsAppMenu).toHaveBeenCalledOnce();
    expect(submenus.map((s) => s.text)).toEqual(MENUS.map((menu) => strings.menus[menu]));

    const commands = submenus.flatMap((s) => s.items.filter((item) => item.id));
    const withMenu = COMMAND_IDS.filter((id) => COMMANDS[id].menu);
    expect(commands.map((item) => item.id).sort()).toEqual([...withMenu].sort());
    for (const item of commands) {
      const id = item.id as CommandId;
      const menu = COMMANDS[id].menu as (typeof MENUS)[number];
      expect(submenus[MENUS.indexOf(menu)].items).toContain(item);
      expect(item.text).toBe(strings.commands[id]);
      const key = keysOf(id)[0];
      expect(item.accelerator).toBe(key && accelerator(key));
    }

    // Copy and paste reach the webview only through the system's own Edit items.
    const edit = submenus[MENUS.indexOf('edit')].items.map((item) => item.item);
    expect(edit).toEqual(expect.arrayContaining(['Undo', 'Cut', 'Copy', 'Paste', 'SelectAll']));
    // Off macOS, Quit ends the File menu.
    expect(submenus[MENUS.indexOf('file')].items.at(-1)?.item).toBe('Quit');

    commands.find((item) => item.id === 'tab.new')?.action?.();
    expect(run).toHaveBeenCalledWith('tab.new');
  });
});
