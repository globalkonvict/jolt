// reference.ts: writes the keyboard shortcuts reference from the command registry.
//
// Why it exists: BUILD_BRIEF section 3.1 asks for a shortcuts reference, and
// it must never disagree with the real shortcuts. The same rows feed the
// in-app reference sheet and docs/reference/shortcuts.md, which a test keeps
// in step with this function.
// Talks to: `registry.ts`, `keys.ts`, `strings.ts`.

import { strings } from '../strings';
import { label } from './keys';
import { COMMAND_IDS, COMMANDS, type CommandId, MENUS, type MenuId } from './registry';
import { keysOf } from './useCommands';

/** One row of the reference: a command and its shortcuts. */
export interface ShortcutRow {
  /** The command. */
  id: CommandId;
  /** Its title. */
  title: string;
  /** Its shortcuts, in CodeMirror's notation. */
  keys: readonly string[];
}

/** Every command with a shortcut, grouped by menu in menu order. */
export function shortcutRows(): { menu: MenuId; rows: ShortcutRow[] }[] {
  return MENUS.map((menu) => ({
    menu,
    rows: COMMAND_IDS.filter((id) => COMMANDS[id].menu === menu && keysOf(id).length > 0).map(
      (id) => ({ id, title: strings.commands[id], keys: keysOf(id) }),
    ),
  })).filter((group) => group.rows.length > 0);
}

/** The text of docs/reference/shortcuts.md. */
export function shortcutsMarkdown(): string {
  const lines = [
    '# Keyboard shortcuts',
    '',
    '<!-- Generated from apps/desktop/src/commands/registry.ts by `pnpm reference` in apps/desktop. Do not edit by hand. -->',
    '',
    'Every command is also in the command palette (Cmd+Shift+P or Ctrl+Shift+P). The app shows the same list under Help, Keyboard shortcuts.',
  ];
  for (const { menu, rows } of shortcutRows()) {
    const keys = (row: ShortcutRow, mac: boolean) =>
      row.keys.map((k) => `\`${label(k, mac)}\``).join(' or ');
    lines.push('', `## ${strings.menus[menu]}`, '');
    lines.push(
      ...table(
        ['Command', 'macOS', 'Windows and Linux'],
        rows.map((row) => [row.title, keys(row, true), keys(row, false)]),
      ),
    );
  }
  return `${lines.join('\n')}\n`;
}

/** A markdown table with padded columns, as the repository's formatter writes them. */
function table(header: string[], rows: string[][]): string[] {
  const widths = header.map((_, i) => Math.max(...[header, ...rows].map((r) => r[i].length)));
  const line = (cells: string[]) => `| ${cells.map((c, i) => c.padEnd(widths[i])).join(' | ')} |`;
  return [line(header), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)];
}
