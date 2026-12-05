// theme.ts: applies a theme, a JSON file of colour tokens plus syntax colours.
//
// Why it exists: themes switch at run time with no rebuild (ADR 0005). A theme
// sets `--color-<name>` and `--syntax-<name>` on the root element; components
// only ever read those custom properties. Dark and light ship built in; `THEMES`
// is the registry of built-in themes (BUILD_BRIEF section 7).
// Talks to: the document root and the system colour-scheme setting.

import dark from './dark.json';
import light from './light.json';

/** A theme file: colour tokens and syntax colours, each a CSS colour. */
export interface Theme {
  /** Name shown in settings. */
  name: string;
  /** Whether native controls and scrollbars should be dark or light. */
  kind: 'dark' | 'light';
  /** Interface colours, by token name (`ground`, `ink`, `accent`, …). */
  colors: Record<string, string>;
  /** Code colours, by highlight tag (`keyword`, `string`, …). */
  syntax: Record<string, string>;
}

/**
 * The built-in themes, in the order Settings lists them. Dark and light are the
 * pair that "system" follows. To add one, add its JSON file here
 * (docs/how-to/add-a-theme.md); the tests check its contrast and its tokens.
 */
export const THEMES = {
  dark: dark as Theme,
  light: light as Theme,
} satisfies Record<string, Theme>;

/**
 * Sets a theme's tokens on `root`.
 * @param theme the theme
 * @param root the element to set them on; the document root by default
 */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(theme.colors)) {
    root.style.setProperty(`--color-${name}`, value);
  }
  for (const [name, value] of Object.entries(theme.syntax)) {
    root.style.setProperty(`--syntax-${name}`, value);
  }
  root.style.colorScheme = theme.kind;
  root.dataset.theme = theme.kind;
}

/**
 * Applies dark or light to match the system, now and whenever it changes.
 * Returns a function that stops following.
 */
export function followSystem(): () => void {
  const query = window.matchMedia('(prefers-color-scheme: dark)');
  const update = () => applyTheme(query.matches ? THEMES.dark : THEMES.light);
  update();
  query.addEventListener('change', update);
  return () => query.removeEventListener('change', update);
}
