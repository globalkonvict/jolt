// theme.ts: xterm.js's colours, read from the app's theme tokens.
//
// Why it exists: colours come only from theme tokens (ADR 0005), and a theme
// switches at run time, so the terminal reads the tokens when it opens and
// again whenever the theme changes. The 16 ANSI colours map onto the tokens
// with the nearest meaning: red is `error`, yellow is `warning`, green the
// string colour, blue and cyan the number colour (no theme has a cyan token,
// and blue is cyan's nearest), magenta the keyword colour. Bright colours are
// the same, except bright black, the "dim" grey prompts use, which is the
// comment colour. Black and white swap ends with the theme's kind, so black
// text stays readable on a light ground and white text on a dark one.
// Talks to: the CSS custom properties on the document root.

import type { ITheme } from '@xterm/xterm';

/** Reads one CSS custom property, such as `--color-ink`. */
export type ReadToken = (name: string) => string;

/**
 * The terminal's colours.
 * @param read reads a token's current value
 * @param kind whether the theme is dark or light
 */
export function terminalTheme(read: ReadToken, kind: 'dark' | 'light'): ITheme {
  const red = read('--color-error');
  const green = read('--syntax-string');
  const yellow = read('--color-warning');
  const blue = read('--syntax-number');
  const magenta = read('--syntax-keyword');
  const ink = read('--color-ink');
  const ground = read('--color-ground');
  const dark = kind === 'dark';
  return {
    background: ground,
    foreground: ink,
    cursor: ink,
    cursorAccent: ground,
    selectionBackground: read('--color-selection'),
    black: dark ? read('--color-raised') : ink,
    red,
    green,
    yellow,
    blue,
    magenta,
    cyan: blue,
    white: read('--color-ink-muted'),
    brightBlack: read('--syntax-comment'),
    brightRed: red,
    brightGreen: green,
    brightYellow: yellow,
    brightBlue: blue,
    brightMagenta: magenta,
    brightCyan: blue,
    brightWhite: dark ? ink : read('--color-rule-strong'),
  };
}

/** Reads a token from the document root, where `theme.ts` sets them. */
export function readRootToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** The applied theme's kind, which `theme.ts` keeps on the root as `data-theme`. */
export function rootThemeKind(): 'dark' | 'light' {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}
