// theme.ts: applies a theme, a JSON file of colour tokens, syntax colours and
// optional fonts.
//
// Why it exists: themes switch at run time with no rebuild (ADR 0005). A theme
// sets `--color-<name>` and `--syntax-<name>` on the root element, and its fonts
// as `--theme-font-code` and `--theme-font-ui` (ADR 0031); components only ever
// read those custom properties. `THEMES` is the registry of built-in themes
// (BUILD_BRIEF section 7).
// Talks to: the document root and the system colour-scheme setting.

import afterglow from './afterglow.json';
import dark from './dark.json';
import light from './light.json';
import nightCity from './night-city.json';
import retrowave from './retrowave.json';
import synthDusk from './synth-dusk.json';
import ultraviolet from './ultraviolet.json';

/** A font file in a theme folder, loaded when the theme is chosen (ADR 0031). */
export interface ThemeFontFile {
  /** The family name the theme's `fonts.code` or `fonts.ui` uses. */
  family: string;
  /** Path inside the themes folder: `<theme folder>/<file>`. */
  path: string;
  /** CSS font weight, such as `400` or `700`. */
  weight: string;
  /** `normal` or `italic`. */
  style: 'normal' | 'italic';
}

/** The fonts a theme asks for. Families must be bundled, installed, or in `files`. */
export interface ThemeFonts {
  /** The code font family, used by the editor, results, console and inspector. */
  code?: string;
  /** The interface font family. */
  ui?: string;
  /** Font files that come with a theme folder. */
  files?: ThemeFontFile[];
}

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
  /** Fonts; the bundled Atkinson Hyperlegible fonts when left out. */
  fonts?: ThemeFonts;
}

/**
 * The built-in themes, in the order Settings lists them. Dark and light are the
 * pair that "system" follows. To add one, add its JSON file here
 * (docs/how-to/add-a-theme.md); the tests check its contrast and its tokens.
 */
export const THEMES = {
  dark: dark as Theme,
  light: light as Theme,
  afterglow: afterglow as Theme,
  synthDusk: synthDusk as Theme,
  ultraviolet: ultraviolet as Theme,
  nightCity: nightCity as Theme,
  retrowave: retrowave as Theme,
} satisfies Record<string, Theme>;

/** Characters that could end a CSS value early; font names never need them. */
const UNSAFE_IN_FONT_NAME = /["';{}\\]/g;

/**
 * Removes the characters that could end a font-family value early.
 * @param family a font family name from a setting or a theme file
 */
export function cleanFamily(family: string): string {
  return family.replace(UNSAFE_IN_FONT_NAME, '').trim();
}

/**
 * A code font stack: the font, then Nerd Font symbols for the icons it lacks.
 * @param family a cleaned font family name
 */
export function codeStack(family: string): string {
  return `"${family}", "Symbols Nerd Font Mono", ui-monospace, monospace`;
}

/** Sets or clears one of the theme's font properties. */
function setFont(root: HTMLElement, name: string, stack: string | null) {
  if (stack === null) root.style.removeProperty(name);
  else root.style.setProperty(name, stack);
}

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
  const code = cleanFamily(theme.fonts?.code ?? '');
  const ui = cleanFamily(theme.fonts?.ui ?? '');
  // Cleared when left out, so switching away from a theme drops its fonts.
  setFont(root, '--theme-font-code', code ? codeStack(code) : null);
  setFont(root, '--theme-font-ui', ui ? `"${ui}", system-ui, sans-serif` : null);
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
