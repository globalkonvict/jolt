// theme.test.ts: the terminal's colours come from the theme tokens, readable in dark and light.

import { describe, expect, it } from 'vitest';
import dark from '../theme/dark.json';
import light from '../theme/light.json';
import { THEMES } from '../theme/theme';
import { terminalTheme } from './theme';

/** WCAG 2 contrast of two `#rrggbb` colours, as `theme/theme.test.ts` measures it. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Reads tokens from a built-in theme file, as the root would hold them. */
const tokensOf =
  (theme: { colors: Record<string, string>; syntax: Record<string, string> }) => (name: string) => {
    const [, group, token] = /^--(color|syntax)-(.+)$/.exec(name) ?? [];
    return (group === 'color' ? theme.colors : theme.syntax)[token] ?? '';
  };

describe('terminalTheme', () => {
  it('maps every colour from a token, with nothing left empty', () => {
    const theme = terminalTheme((name) => name, 'dark');
    expect(theme).toMatchObject({
      background: '--color-ground',
      foreground: '--color-ink',
      cursor: '--color-ink',
      selectionBackground: '--color-selection',
      red: '--color-error',
      yellow: '--color-warning',
      green: '--syntax-string',
      blue: '--syntax-number',
      cyan: '--syntax-number',
      magenta: '--syntax-keyword',
      brightBlack: '--syntax-comment',
    });
    for (const kind of ['dark', 'light'] as const) {
      for (const theme of [dark, light]) {
        const colours = Object.values(terminalTheme(tokensOf(theme), kind));
        expect(colours).toHaveLength(21);
        expect(colours.every((c) => typeof c === 'string' && c !== '')).toBe(true);
      }
    }
  });

  it.each(Object.values(THEMES))('$name: text colours keep 3:1 or more on the ground', (theme) => {
    const colours = terminalTheme(tokensOf(theme), theme.kind);
    const { background, cursorAccent, selectionBackground, ...text } = colours;
    // Dark themes draw ANSI black as dark as the ground, as terminals do; it is for backgrounds.
    if (theme.kind === 'dark') delete text.black;
    for (const [name, colour] of Object.entries(text)) {
      expect(contrast(colour as string, background as string), name).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps black and white text readable on either ground', () => {
    const onDark = terminalTheme(tokensOf(dark), 'dark');
    expect(onDark.white).toBe(dark.colors['ink-muted']);
    expect(onDark.brightWhite).toBe(dark.colors.ink);
    expect(onDark.black).toBe(dark.colors.raised);
    const onLight = terminalTheme(tokensOf(light), 'light');
    expect(onLight.black).toBe(light.colors.ink);
    expect(onLight.white).toBe(light.colors['ink-muted']);
    expect(onLight.brightWhite).toBe(light.colors['rule-strong']);
  });
});
