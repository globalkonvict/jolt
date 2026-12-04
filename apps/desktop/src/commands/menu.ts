// menu.ts: builds the desktop app's native menu bar from the command registry.
//
// Why it exists: ADR 0023: a command's one registration gives its menu item.
// The Edit menu also carries the system's own Undo, Cut, Copy and Paste items;
// on macOS a webview gets no copy and paste without them. On macOS the first
// submenu is the application menu (About, Settings, Hide, Quit).
// Talks to: Tauri's menu API (permission `core:menu:default`), `registry.ts`.

import {
  Menu,
  type MenuItemOptions,
  type PredefinedMenuItemOptions,
  Submenu,
} from '@tauri-apps/api/menu';
import { PRODUCT_NAME, strings } from '../strings';
import { accelerator, IS_MAC } from './keys';
import { COMMAND_IDS, COMMANDS, type CommandId, MENUS, type MenuId } from './registry';
import { keysOf } from './useCommands';

type Item = MenuItemOptions | PredefinedMenuItemOptions;

const system = (...items: PredefinedMenuItemOptions['item'][]): Item[] =>
  items.map((item) => ({ item }));

/**
 * Sets the window's menu bar. Menu items run commands through `run`.
 * @param run runs a command, as its shortcut would
 */
export async function buildMenu(run: (id: CommandId) => void): Promise<void> {
  const command = (id: CommandId): Item => {
    const key = keysOf(id)[0];
    return {
      id,
      text: strings.commands[id],
      action: () => run(id),
      accelerator: key && accelerator(key),
    };
  };
  // On macOS, Settings sits in the application menu, where people look for it.
  const commandsIn = (menu: MenuId) =>
    COMMAND_IDS.filter(
      (id) => COMMANDS[id].menu === menu && !(IS_MAC && id === 'view.settings'),
    ).map(command);
  const itemsOf = (menu: MenuId): Item[] => {
    if (menu === 'edit') {
      return [
        ...system('Undo', 'Redo', 'Separator', 'Cut', 'Copy', 'Paste', 'SelectAll', 'Separator'),
        ...commandsIn(menu),
      ];
    }
    if (menu === 'file' && !IS_MAC) return [...commandsIn(menu), ...system('Separator', 'Quit')];
    return commandsIn(menu);
  };
  const submenus = MENUS.map((menu) => ({ text: strings.menus[menu], items: itemsOf(menu) }));
  if (IS_MAC) {
    submenus.unshift({
      text: PRODUCT_NAME,
      items: [
        { item: { About: null } },
        ...system('Separator'),
        command('view.settings'),
        ...system('Separator', 'Services', 'Separator', 'Hide', 'HideOthers', 'ShowAll'),
        ...system('Separator', 'Quit'),
      ],
    });
    submenus.splice(-1, 0, {
      text: strings.menus.window,
      items: system('Minimize', 'Zoom', 'Fullscreen'),
    });
  }
  const items = await Promise.all(submenus.map((options) => Submenu.new(options)));
  await (await Menu.new({ items })).setAsAppMenu();
}
