// themes.test.ts: user theme files are checked and laid over a built-in theme.

import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { THEMES } from './theme';
import { parseUserTheme } from './themes';

describe('parseUserTheme', () => {
  it('lays a partial theme over the built-in theme of its kind', () => {
    const theme = parseUserTheme(
      JSON.stringify({ name: 'Plum', kind: 'light', colors: { accent: '#7a2e6b' } }),
    );
    expect(theme).toMatchObject({ name: 'Plum', kind: 'light' });
    if (typeof theme === 'string') throw new Error(theme);
    expect(theme.colors.accent).toBe('#7a2e6b');
    expect(theme.colors.ground).toBe(THEMES.light.colors.ground);
    expect(theme.syntax).toEqual(THEMES.light.syntax);
  });

  it('drops values that are not plain colours, so a theme cannot fetch anything', () => {
    const theme = parseUserTheme(
      JSON.stringify({
        name: 'Sneaky',
        kind: 'dark',
        colors: {
          ground: 'url(https://example.com/x.png)',
          ink: 'oklch(0.9 0.02 300)',
          'a;b': 'red',
        },
      }),
    );
    if (typeof theme === 'string') throw new Error(theme);
    expect(theme.colors.ground).toBe(THEMES.dark.colors.ground);
    expect(theme.colors.ink).toBe('oklch(0.9 0.02 300)');
    expect(theme.colors['a;b']).toBeUndefined();
  });

  it('says why a file cannot be used', () => {
    expect(parseUserTheme('{')).toBe(strings.themes.notJson);
    expect(parseUserTheme('{"kind":"dark"}')).toBe(strings.themes.noName);
    expect(parseUserTheme('{"name":"x","kind":"blue"}')).toBe(strings.themes.badKind);
    expect(parseUserTheme('{"name":"x","kind":"dark","colors":[]}')).toBe(
      strings.themes.badColours,
    );
  });
});
