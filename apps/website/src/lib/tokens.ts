// tokens.ts: the app's colour tokens as CSS for the website.
//
// Why it exists: the website shares the app's design tokens (BUILD_BRIEF
// section 12; ADR 0027). The app sets them from its theme files at run time;
// the website writes the same `--color-*` and `--syntax-*` properties into its
// pages at build time, so a theme change reaches both with no copy to update.
// Talks to: `apps/desktop/src/theme/dark.json` and `light.json`.

import dark from '../../../desktop/src/theme/dark.json';
import light from '../../../desktop/src/theme/light.json';

/** The parts of an app theme file the website reads. */
interface ThemeFile {
  kind: string;
  colors: Record<string, string>;
  syntax: Record<string, string>;
}

/**
 * One theme's custom properties, as CSS declarations.
 * @param theme an app theme file
 */
export function declarations(theme: ThemeFile): string {
  const colors = Object.entries(theme.colors).map(([name, value]) => `--color-${name}:${value};`);
  const syntax = Object.entries(theme.syntax).map(([name, value]) => `--syntax-${name}:${value};`);
  return [...colors, ...syntax, `color-scheme:${theme.kind};`].join('');
}

/**
 * The tokens for both themes.
 *
 * - `system`: follows the operating system's setting, with no script (the landing page).
 * - `starlight`: follows Starlight's theme switch, which sets `data-theme` on the root.
 *   Without JavaScript there is no `data-theme`, so the system's setting applies.
 * @param mode how the page picks dark or light
 */
export function tokensCss(mode: 'system' | 'starlight'): string {
  const lightWhen = mode === 'system' ? ':root' : ':root:not([data-theme])';
  const css = [
    `:root{${declarations(dark)}}`,
    `@media (prefers-color-scheme: light){${lightWhen}{${declarations(light)}}}`,
  ];
  if (mode === 'starlight') css.push(`:root[data-theme='light']{${declarations(light)}}`);
  return css.join('');
}
