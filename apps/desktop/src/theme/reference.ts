// reference.ts: writes docs/reference/theme-tokens.md from the built-in themes.
//
// Why it exists: theme authors need every token's name, purpose and built-in
// values (BUILD_BRIEF section 11). The values come from the theme files, so
// the reference cannot drift; a test keeps the file in step.
// Talks to: `dark.json`, `light.json`, `../markdownTable`.

import { markdownTable } from '../markdownTable';
import dark from './dark.json';
import light from './light.json';

// Typed by dark.json's keys, so a new token does not compile until it is described here.
const COLOR_USES: Record<keyof typeof dark.colors, string> = {
  ground: 'The editor and results background.',
  panel: 'One step off the ground: the bottom panel, the status line, sheets.',
  raised: 'Floating surfaces above the panel, such as the command palette.',
  ink: 'Body text.',
  'ink-muted': 'Line numbers, labels, sources, and results from older code.',
  rule: 'Hairlines between panes and rows.',
  'rule-strong': 'Control borders.',
  strip: 'The top strip that holds the tabs.',
  'strip-ink': 'Text on the strip, and the fill of the Run button.',
  'strip-ink-muted': 'Quieter text and hairlines on the strip.',
  'strip-hover': 'Hover on the strip, and the selected Live or Manual option.',
  accent: 'Focus rings, change bars, the active panel tab and the inspected result.',
  selection: 'Text selection, search matches, and the result open in the inspector.',
  'active-line': "The editor's current line and hovered rows.",
  error: 'Errors, failed asserts and `console.error`.',
  'error-ground': 'The background behind an error.',
  warning: '`console.warn`, runtime warnings and missing packages.',
  'warning-ground': 'The background behind a warning, and lines that differ in compare mode.',
  glow: 'A soft glow around code text, for neon themes. `currentColor` makes each token glow in its own colour; `transparent` turns it off. The "Glow brightness" setting scales it.',
};

const SYNTAX_USES: Record<keyof typeof dark.syntax, string> = {
  keyword: 'Keywords such as `const`, `if` and `typeof`.',
  string: 'Strings, template literals and regular expressions.',
  number: 'Numbers, `true`, `false`, `null` and `undefined`.',
  comment: 'Comments.',
  function: 'Names of called functions and methods.',
  type: 'Type names, class names and namespaces.',
  property: 'Property names.',
  punctuation: 'Brackets, commas and operators.',
};

const LIGHT: { colors: Record<string, string>; syntax: Record<string, string> } = light;

/** The text of docs/reference/theme-tokens.md. */
export function themeTokensMarkdown(): string {
  const row = (group: 'colors' | 'syntax', uses: Record<string, string>) =>
    Object.entries(uses).map(([name, use]) => [
      `\`${name}\``,
      use,
      `\`${(dark[group] as Record<string, string>)[name]}\``,
      `\`${LIGHT[group][name]}\``,
    ]);
  return [
    '# Theme tokens',
    '',
    '<!-- Generated from apps/desktop/src/theme by `pnpm reference` in apps/desktop. Do not edit by hand. -->',
    '',
    'A theme is a JSON file with a `name`, a `kind` (`"dark"` or `"light"`), `colors`, `syntax` and optional `fonts`. Each token becomes a CSS variable on the window: `--color-<name>` and `--syntax-<name>`. A theme in the themes folder may set only some tokens; the rest come from the built-in theme it `extends`, or the one of the same kind. A built-in theme sets every token. See [Add a theme](../how-to/add-a-theme.md).',
    '',
    'Text tokens must keep a contrast of 4.5:1 on the grounds they are used on, and `accent` 3:1 as an outline; `apps/desktop/src/theme/theme.test.ts` checks every built-in theme.',
    '',
    '## Interface colours (`colors`)',
    '',
    ...markdownTable(['Token', 'Used for', 'Dark', 'Light'], row('colors', COLOR_USES)),
    '',
    '## Code colours (`syntax`)',
    '',
    'Each is used on `ground`.',
    '',
    ...markdownTable(['Token', 'Used for', 'Dark', 'Light'], row('syntax', SYNTAX_USES)),
    '',
  ].join('\n');
}
