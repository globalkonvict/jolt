// filter.test.ts: words in any order, or initials; shortcuts as either platform writes them.

import { describe, expect, it } from 'vitest';
import { matchesQuery, matchesShortcut } from './filter';

describe('matchesQuery', () => {
  it('finds titles by words in any order, by initials, and everything when empty', () => {
    expect(matchesQuery('New tab', 'tab new')).toBe(true);
    expect(matchesQuery('New tab', 'NT')).toBe(true);
    expect(matchesQuery('Show the inspector', 'sti')).toBe(true);
    expect(matchesQuery('New tab', '')).toBe(true);
    expect(matchesQuery('New tab', 'close')).toBe(false);
    expect(matchesQuery('New tab', 'tn')).toBe(false);
  });
});

describe('matchesShortcut', () => {
  it('reads macOS symbols and words, in any order and case', () => {
    for (const typed of ['cmd s', '⌘S', 'Cmd+S', 'command-s', ' ⌘ s ']) {
      expect(matchesShortcut('Mod-s', typed)).toBe(true);
    }
    expect(matchesShortcut('Mod-Shift-p', '⇧⌘P')).toBe(true);
    expect(matchesShortcut('Mod-Shift-p', 'shift cmd p')).toBe(true);
    expect(matchesShortcut('Shift-Alt-f', 'opt shift f')).toBe(true);
    expect(matchesShortcut('Mod-Enter', 'cmd return')).toBe(true);
    expect(matchesShortcut('Ctrl-Tab', '⌃⇥')).toBe(true);
  });

  it('reads Ctrl, Alt and Shift words, and keys with no modifier', () => {
    expect(matchesShortcut('Mod-Shift-p', 'ctrl+shift+p')).toBe(true);
    expect(matchesShortcut('Mod-.', 'Ctrl+.')).toBe(true);
    expect(matchesShortcut('Mod-,', 'control ,')).toBe(true);
    expect(matchesShortcut('Shift-Alt-f', 'alt+shift+f')).toBe(true);
    expect(matchesShortcut('F9', 'f9')).toBe(true);
  });

  it('wants every modifier and nothing more, and ignores plain words', () => {
    expect(matchesShortcut('Mod-Shift-s', 'cmd s')).toBe(false);
    expect(matchesShortcut('Mod-s', 'cmd shift s')).toBe(false);
    expect(matchesShortcut('Mod-s', 'cmd')).toBe(false);
    expect(matchesShortcut('Mod-s', 's')).toBe(false);
    expect(matchesShortcut('F9', 'f')).toBe(false);
    expect(matchesShortcut('Ctrl-Tab', 'new tab')).toBe(false);
    expect(matchesShortcut('Mod-s', '')).toBe(false);
  });
});
