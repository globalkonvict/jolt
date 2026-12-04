// keys.ts: reads, matches and prints keyboard shortcuts.
//
// Why it exists: a command's shortcut is written once, in CodeMirror's notation
// (`Mod-Shift-p`, where Mod is Cmd on macOS and Ctrl elsewhere), and that one
// string must match key presses, label the palette and the reference, and
// become the native menu's accelerator (ADR 0023).
// Talks to: nothing. Used by the command registry, the palette and the menu.

/** Whether this is macOS, where Mod means Cmd. */
export const IS_MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

interface Parsed {
  key: string;
  mod: boolean;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
}

function parse(shortcut: string): Parsed {
  const parts = shortcut.split('-');
  // A trailing `-` means the key itself is the minus sign (`Mod--`).
  const key = shortcut.endsWith('--') ? '-' : (parts.at(-1) ?? '');
  const has = (name: string) => parts.slice(0, -1).includes(name);
  return { key, mod: has('Mod'), ctrl: has('Ctrl'), shift: has('Shift'), alt: has('Alt') };
}

/**
 * Whether a key press is `shortcut`.
 * @param event the key press
 * @param shortcut in CodeMirror's notation, such as `Mod-Shift-p`
 * @param mac whether Mod means Cmd
 */
export function matches(event: KeyboardEvent, shortcut: string, mac = IS_MAC): boolean {
  const s = parse(shortcut);
  const wantMeta = mac && s.mod;
  const wantCtrl = s.ctrl || (!mac && s.mod);
  // `code` keeps letters and digits right when Alt or Shift change `key` (Alt-f is ƒ on macOS).
  const pressed = /^Key[A-Z]$|^Digit\d$/.test(event.code)
    ? event.code.slice(-1).toLowerCase()
    : event.key.toLowerCase();
  return (
    pressed === s.key.toLowerCase() &&
    event.metaKey === wantMeta &&
    event.ctrlKey === wantCtrl &&
    event.shiftKey === s.shift &&
    event.altKey === s.alt
  );
}

const NAMES: Record<string, [mac: string, other: string]> = {
  Enter: ['↩', 'Enter'],
  Tab: ['⇥', 'Tab'],
  Escape: ['Esc', 'Esc'],
  ',': [',', ','],
  '.': ['.', '.'],
};

/**
 * How a shortcut is shown: `⌘⇧P` on macOS, `Ctrl+Shift+P` elsewhere.
 * @param shortcut in CodeMirror's notation
 * @param mac whether to show macOS symbols
 */
export function label(shortcut: string, mac = IS_MAC): string {
  const s = parse(shortcut);
  const key = NAMES[s.key]?.[mac ? 0 : 1] ?? s.key.toUpperCase();
  if (mac) {
    return `${s.ctrl ? '⌃' : ''}${s.alt ? '⌥' : ''}${s.shift ? '⇧' : ''}${s.mod ? '⌘' : ''}${key}`;
  }
  const mods = [s.ctrl || s.mod ? 'Ctrl' : '', s.alt ? 'Alt' : '', s.shift ? 'Shift' : ''];
  return [...mods.filter(Boolean), key].join('+');
}

/**
 * The native menu's accelerator for a shortcut, such as `CmdOrCtrl+Shift+P`.
 * @param shortcut in CodeMirror's notation
 */
export function accelerator(shortcut: string): string {
  const s = parse(shortcut);
  const mods = [
    s.mod ? 'CmdOrCtrl' : '',
    s.ctrl ? 'Ctrl' : '',
    s.alt ? 'Alt' : '',
    s.shift ? 'Shift' : '',
  ];
  return [...mods.filter(Boolean), s.key.length === 1 ? s.key.toUpperCase() : s.key].join('+');
}
