// reference.ts: writes the keyboard shortcuts reference from the command registry.
//
// Why it exists: BUILD_BRIEF section 3.1 asks for a shortcuts reference, and
// it must never disagree with the real shortcuts. The same rows feed the
// in-app reference sheet and docs/reference/shortcuts.md, which a test keeps
// in step with this function. Keys that belong to one part of the window
// (moving between results, a tree's arrows) are not commands; they come from
// `strings.keysInPlace` and close both lists.
// Talks to: `registry.ts`, `keys.ts`, `strings.ts`.

import { markdownTable as table } from '../markdownTable';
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

/** A Markdown code span; one that holds a backtick (Ctrl+`) needs double backticks around it. */
const code = (text: string) => {
  if (!text.includes('`')) return `\`${text}\``;
  // CommonMark needs a space inside the fence only next to a backtick; Biome strips the others.
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `\`\`${pad}${text}${pad}\`\``;
};

/** The text of docs/reference/shortcuts.md. */
export function shortcutsMarkdown(): string {
  const lines = [
    '# Keyboard shortcuts',
    '',
    '<!-- Generated from apps/desktop/src/commands/registry.ts by `pnpm reference` in apps/desktop. Do not edit by hand. -->',
    '',
    'Every command is also in the command palette (Cmd+Shift+P or Ctrl+Shift+P). The app shows the same list under Help, Keyboard shortcuts.',
  ];
  const head = ['Command', 'macOS', 'Windows and Linux'];
  for (const { menu, rows } of shortcutRows()) {
    const keys = (row: ShortcutRow, mac: boolean) =>
      row.keys.map((k) => code(label(k, mac))).join(' or ');
    lines.push('', `## ${strings.menus[menu]}`, '');
    lines.push(
      ...table(
        head,
        rows.map((row) => [row.title, keys(row, true), keys(row, false)]),
      ),
    );
  }
  lines.push('', `## ${strings.keysInPlace.title}`, '');
  lines.push(
    ...table(
      head,
      strings.keysInPlace.rows.map(([what, mac, other]) => [what, code(mac), code(other)]),
    ),
  );
  lines.push('', strings.palette.macTabNote);
  return `${lines.join('\n')}\n`;
}
