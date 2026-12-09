// themes.test.ts: user theme files are checked and laid over a built-in theme.

import { describe, expect, it } from 'vitest';
import { defaults } from '../settings/registry';
import { createStore } from '../state/store';
import { strings } from '../strings';
import { fakeIpc } from '../test/fakeIpc';
import { THEMES } from './theme';
import { parseUserTheme, startThemes } from './themes';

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

describe('parseUserTheme with fonts and extends', () => {
  it('builds on any built-in theme with extends, taking its kind and fonts', () => {
    const theme = parseUserTheme(
      JSON.stringify({ name: 'Hotter', extends: 'afterglow', colors: { accent: '#ff00aa' } }),
    );
    if (typeof theme === 'string') throw new Error(theme);
    expect(theme.kind).toBe('dark');
    expect(theme.colors.ground).toBe(THEMES.afterglow.colors.ground);
    expect(theme.colors.accent).toBe('#ff00aa');
    expect(theme.fonts?.code).toBe('JetBrains Mono');
    expect(parseUserTheme('{"name":"x","extends":"nope"}')).toBe(
      strings.themes.badExtends(Object.keys(THEMES)),
    );
  });

  it('takes font files only from a theme folder, with safe names', () => {
    const text = JSON.stringify({
      name: 'Neon',
      kind: 'dark',
      fonts: {
        code: 'Neon Mono',
        files: [
          { family: 'Neon Mono', file: 'NeonMono.woff2' },
          { family: 'Neon Mono', file: 'NeonMono-Bold.ttf', weight: 700, style: 'italic' },
        ],
      },
    });
    const theme = parseUserTheme(text, 'neon/theme.json');
    if (typeof theme === 'string') throw new Error(theme);
    expect(theme.fonts?.files).toEqual([
      { family: 'Neon Mono', path: 'neon/NeonMono.woff2', weight: '400', style: 'normal' },
      { family: 'Neon Mono', path: 'neon/NeonMono-Bold.ttf', weight: '700', style: 'italic' },
    ]);
    expect(parseUserTheme(text, 'neon.json')).toBe(strings.themes.fontsNeedFolder);
    for (const file of ['../x.ttf', 'a/b.ttf', 'x.svg', '.x.ttf']) {
      const bad = JSON.stringify({
        name: 'Bad',
        kind: 'dark',
        fonts: { files: [{ family: 'X', file }] },
      });
      expect(parseUserTheme(bad, 'neon/theme.json'), file).toBe(strings.themes.badFonts);
    }
    expect(parseUserTheme('{"name":"x","kind":"dark","fonts":{"code":1}}')).toBe(
      strings.themes.badFonts,
    );
  });
});

describe('parseUserTheme with a VS Code theme', () => {
  it('converts it and lays it over the built-in theme', () => {
    const theme = parseUserTheme(
      '{ // note\n "type": "light", "colors": { "editor.background": "#fafafa", }, }',
      'paper.json',
    );
    if (typeof theme === 'string') throw new Error(theme);
    expect(theme).toMatchObject({ name: 'paper', kind: 'light' });
    expect(theme.colors.ground).toBe('#fafafa');
    expect(theme.colors.ink).toBe(THEMES.light.colors.ink);
  });
});

describe('startThemes', () => {
  it('lists a VS Code theme under its name', async () => {
    const ipc = {
      ...fakeIpc(),
      userThemes: async () => [{ file: 'x.json', text: '{"name":"Dusk","type":"dark"}' }],
    };
    const themes = startThemes(ipc, createStore(defaults()));
    await themes.reload();
    expect(themes.state.get().options.map((o) => o.name)).toContain('Dusk');
    expect(themes.state.get().problems).toEqual([]);
  });
});
