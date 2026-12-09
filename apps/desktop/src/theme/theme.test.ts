// theme.test.ts: themes become CSS variables, and their text colours pass WCAG AA.

import { describe, expect, it } from 'vitest';
import { applyTheme, THEMES } from './theme';

/** WCAG 2 relative luminance of `#rrggbb`. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('themes', () => {
  it.each(Object.values(THEMES))('$name keeps text at 4.5:1 or more on its grounds', (theme) => {
    const c = theme.colors;
    const pairs: [string, string][] = [
      ...['ink', 'ink-muted', 'error', 'warning', 'accent'].map((t): [string, string] => [
        t,
        'ground',
      ]),
      ...['ink', 'ink-muted'].map((t): [string, string] => [t, 'panel']),
      ['error', 'error-ground'],
      ['warning', 'warning-ground'],
      // Runtime compare: values on a differing line, in the results and the inspector.
      ...['ink', 'ink-muted', 'error'].map((t): [string, string] => [t, 'warning-ground']),
      ['warning', 'panel'],
      ['strip-ink', 'strip'],
      ['strip-ink', 'strip-hover'],
      ['ink', 'selection'],
      ['ink-muted', 'selection'],
      ['strip-ink-muted', 'strip'],
      // Onboarding's solid button: ground text on an ink fill, and on its hover.
      ['ground', 'ink'],
      ['ground', 'ink-muted'],
      ...Object.keys(theme.syntax).map((s): [string, string] => [`syntax:${s}`, 'ground']),
    ];
    for (const [fg, bg] of pairs) {
      const color = fg.startsWith('syntax:') ? theme.syntax[fg.slice(7)] : c[fg];
      expect(contrast(color, c[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(Object.values(THEMES))(
    '$name keeps state outlines at 3:1 or more (WCAG 1.4.11)',
    (theme) => {
      const c = theme.colors;
      for (const bg of ['ground', 'selection']) {
        expect(contrast(c.accent, c[bg]), `accent on ${bg}`).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it.each(Object.values(THEMES))('$name sets every token the dark theme sets', (theme) => {
    // A built-in theme is not laid over another, so a missing token would be unset.
    expect(Object.keys(theme.colors).sort()).toEqual(Object.keys(THEMES.dark.colors).sort());
    expect(Object.keys(theme.syntax).sort()).toEqual(Object.keys(THEMES.dark.syntax).sort());
  });

  it('sets custom properties and the colour scheme', () => {
    const root = document.createElement('div');
    applyTheme(THEMES.light, root);
    expect(root.style.getPropertyValue('--color-ink')).toBe(THEMES.light.colors.ink);
    expect(root.style.getPropertyValue('--syntax-keyword')).toBe(THEMES.light.syntax.keyword);
    expect(root.dataset.theme).toBe('light');
  });

  it("sets a theme's fonts, with Nerd Font symbols behind the code font, and clears them after", () => {
    const root = document.createElement('div');
    applyTheme({ ...THEMES.afterglow, fonts: { code: 'JetBrains Mono', ui: 'Inter";x' } }, root);
    expect(root.style.getPropertyValue('--theme-font-code')).toBe(
      '"JetBrains Mono", "Symbols Nerd Font Mono", ui-monospace, monospace',
    );
    expect(root.style.getPropertyValue('--theme-font-ui')).toBe('"Interx", system-ui, sans-serif');
    applyTheme(THEMES.dark, root);
    expect(root.style.getPropertyValue('--theme-font-code')).toBe('');
    expect(root.style.getPropertyValue('--theme-font-ui')).toBe('');
  });
});
