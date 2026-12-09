// filter.ts: matches what someone typed against a title, by words or initials,
// or against a shortcut, by its keys.
//
// Why it exists: the palette and the snippets list both narrow a list as you
// type. "new tab", "tab new" and "nt" all find "New tab", and "cmd s", "⌘S"
// and "ctrl+s" all find Save.
// Talks to: `commands/keys.ts`, for how a shortcut is shown.

import { label } from '../commands/keys';

/**
 * Whether `query` finds `title`: every typed word appears in it, or the
 * typed letters start the title's word initials.
 * @param title the text to search, such as a command title
 * @param query what was typed
 */
export function matchesQuery(title: string, query: string): boolean {
  const text = title.toLowerCase();
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  if (words.every((word) => text.includes(word))) return true;
  const initials = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => w[0])
    .join('');
  return words.length === 1 && initials.startsWith(words[0]);
}

/** Symbols and words people type for a key, by the one name used to compare. */
const KEY_NAMES: Record<string, string> = {
  '⌘': 'cmd',
  command: 'cmd',
  meta: 'cmd',
  '⌃': 'ctrl',
  control: 'ctrl',
  '⌥': 'alt',
  option: 'alt',
  opt: 'alt',
  '⇧': 'shift',
  '↩': 'enter',
  return: 'enter',
  '⇥': 'tab',
  escape: 'esc',
};

const MODIFIERS = ['cmd', 'ctrl', 'alt', 'shift'];

/**
 * A key combination in one spelling, such as `cmd+shift+p`, or null when the
 * text is not one key with modifiers. Modifiers may come in any order.
 */
function chord(text: string): string | null {
  // Each symbol is a part of its own, so `⇧⌘P` reads like `shift cmd p`.
  const parts = text.toLowerCase().match(/[⌘⌃⌥⇧↩⇥]|[^\s+⌘⌃⌥⇧↩⇥-]+/g) ?? [];
  const names = parts.map((part) => KEY_NAMES[part] ?? part);
  const keys = names.filter((name) => !MODIFIERS.includes(name));
  if (keys.length !== 1) return null;
  return [...MODIFIERS.filter((m) => names.includes(m)), keys[0]].join('+');
}

/**
 * Whether `query` is `shortcut` typed out, as macOS shows it (`⌘S`, `cmd s`)
 * or as Windows and Linux do (`Ctrl+S`), whichever this computer is: people
 * read shortcuts from docs written for either.
 * @param shortcut in CodeMirror's notation, such as `Mod-s`
 * @param query what was typed
 */
export function matchesShortcut(shortcut: string, query: string): boolean {
  const typed = chord(query);
  return typed !== null && [true, false].some((mac) => chord(label(shortcut, mac)) === typed);
}
