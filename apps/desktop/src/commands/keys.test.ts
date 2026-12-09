// keys.test.ts: one shortcut string matches, labels and becomes a menu accelerator.

import { describe, expect, it } from 'vitest';
import { accelerator, label, matches } from './keys';

const press = (key: string, code: string, mods: Partial<KeyboardEvent> = {}) =>
  new KeyboardEvent('keydown', { key, code, ...mods });

describe('keys', () => {
  it('matches Mod as Cmd on macOS and Ctrl elsewhere, with exact modifiers', () => {
    expect(
      matches(press('p', 'KeyP', { metaKey: true, shiftKey: true }), 'Mod-Shift-p', true),
    ).toBe(true);
    expect(
      matches(press('P', 'KeyP', { ctrlKey: true, shiftKey: true }), 'Mod-Shift-p', false),
    ).toBe(true);
    expect(matches(press('p', 'KeyP', { metaKey: true }), 'Mod-Shift-p', true)).toBe(false);
    expect(
      matches(press('p', 'KeyP', { ctrlKey: true, shiftKey: true }), 'Mod-Shift-p', true),
    ).toBe(false);
  });

  it('reads letters from the key position, so Alt and Shift do not change them', () => {
    expect(matches(press('ƒ', 'KeyF', { altKey: true, shiftKey: true }), 'Shift-Alt-f', true)).toBe(
      true,
    );
    expect(matches(press('Enter', 'Enter', { metaKey: true }), 'Mod-Enter', true)).toBe(true);
    expect(matches(press('Tab', 'Tab', { ctrlKey: true }), 'Ctrl-Tab', true)).toBe(true);
    expect(matches(press(',', 'Comma', { ctrlKey: true }), 'Mod-,', false)).toBe(true);
    expect(matches(press('F2', 'F2'), 'F2', true)).toBe(true);
  });

  it('labels and converts shortcuts', () => {
    expect(label('Mod-Shift-p', true)).toBe('⇧⌘P');
    expect(label('Mod-Shift-p', false)).toBe('Ctrl+Shift+P');
    expect(label('Mod-Enter', true)).toBe('⌘↩');
    expect(label('Ctrl-Tab', false)).toBe('Ctrl+Tab');
    expect(accelerator('Mod-Shift-p')).toBe('CmdOrCtrl+Shift+P');
    expect(accelerator('Mod-,')).toBe('CmdOrCtrl+,');
    expect(accelerator('F1')).toBe('F1');
  });

  it('reads, labels and converts the terminal toggle, Ctrl+backtick, on every platform', () => {
    for (const mac of [true, false]) {
      expect(matches(press('`', 'Backquote', { ctrlKey: true }), 'Ctrl-`', mac)).toBe(true);
      expect(matches(press('`', 'Backquote', { metaKey: true }), 'Ctrl-`', mac)).toBe(false);
    }
    expect(label('Ctrl-`', true)).toBe('⌃`');
    expect(label('Ctrl-`', false)).toBe('Ctrl+`');
    // Tauri's menu (muda) reads "`" as the Backquote key.
    expect(accelerator('Ctrl-`')).toBe('Ctrl+`');
  });
});
