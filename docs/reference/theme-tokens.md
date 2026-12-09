# Theme tokens

<!-- Generated from apps/desktop/src/theme by `pnpm reference` in apps/desktop. Do not edit by hand. -->

A theme is a JSON file with a `name`, a `kind` (`"dark"` or `"light"`), `colors`, `syntax` and optional `fonts`. Each token becomes a CSS variable on the window: `--color-<name>` and `--syntax-<name>`. A theme in the themes folder may set only some tokens; the rest come from the built-in theme it `extends`, or the one of the same kind. A built-in theme sets every token. See [Add a theme](../how-to/add-a-theme.md).

Text tokens must keep a contrast of 4.5:1 on the grounds they are used on, and `accent` 3:1 as an outline; `apps/desktop/src/theme/theme.test.ts` checks every built-in theme.

## Interface colours (`colors`)

| Token             | Used for                                                                                                                                                                    | Dark          | Light         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------- |
| `ground`          | The editor and results background.                                                                                                                                          | `#0e1015`     | `#f5f6f9`     |
| `panel`           | One step off the ground: the bottom panel, the status line, sheets.                                                                                                         | `#151821`     | `#eceef3`     |
| `raised`          | Floating surfaces above the panel, such as the command palette.                                                                                                             | `#1b1f2a`     | `#ffffff`     |
| `ink`             | Body text.                                                                                                                                                                  | `#e5e7ee`     | `#14161c`     |
| `ink-muted`       | Line numbers, labels, sources, and results from older code.                                                                                                                 | `#a0a6b5`     | `#545b6b`     |
| `rule`            | Hairlines between panes and rows.                                                                                                                                           | `#262b37`     | `#d7dbe3`     |
| `rule-strong`     | Control borders.                                                                                                                                                            | `#687083`     | `#868d9d`     |
| `strip`           | The top strip that holds the tabs.                                                                                                                                          | `#4b214b`     | `#5c2a5c`     |
| `strip-ink`       | Text on the strip, and the fill of the Run button.                                                                                                                          | `#f6eef6`     | `#fbf7fb`     |
| `strip-ink-muted` | Quieter text and hairlines on the strip.                                                                                                                                    | `#d2b9d1`     | `#dcc6db`     |
| `strip-hover`     | Hover on the strip, and the selected Live or Manual option.                                                                                                                 | `#5a2a5a`     | `#6b356b`     |
| `accent`          | Focus rings, change bars, the active panel tab and the inspected result.                                                                                                    | `#d59ad3`     | `#8b3a8a`     |
| `selection`       | Text selection, search matches, and the result open in the inspector.                                                                                                       | `#3a2440`     | `#e5d3e5`     |
| `active-line`     | The editor's current line and hovered rows.                                                                                                                                 | `#141821`     | `#eef0f5`     |
| `error`           | Errors, failed asserts and `console.error`.                                                                                                                                 | `#ff8f86`     | `#b42318`     |
| `error-ground`    | The background behind an error.                                                                                                                                             | `#2a1416`     | `#fbeae8`     |
| `warning`         | `console.warn`, runtime warnings and missing packages.                                                                                                                      | `#f0c05a`     | `#8a5300`     |
| `warning-ground`  | The background behind a warning, and lines that differ in compare mode.                                                                                                     | `#2a2112`     | `#fcf1dc`     |
| `glow`            | A soft glow around code text, for neon themes. `currentColor` makes each token glow in its own colour; `transparent` turns it off. The "Glow brightness" setting scales it. | `transparent` | `transparent` |

## Code colours (`syntax`)

Each is used on `ground`.

| Token         | Used for                                            | Dark      | Light     |
| ------------- | --------------------------------------------------- | --------- | --------- |
| `keyword`     | Keywords such as `const`, `if` and `typeof`.        | `#e0a6de` | `#7a2e79` |
| `string`      | Strings, template literals and regular expressions. | `#9bd3a8` | `#2c6a3c` |
| `number`      | Numbers, `true`, `false`, `null` and `undefined`.   | `#8ec5f0` | `#1d5b8a` |
| `comment`     | Comments.                                           | `#8c93a3` | `#626878` |
| `function`    | Names of called functions and methods.              | `#e5e7ee` | `#14161c` |
| `type`        | Type names, class names and namespaces.             | `#e0a6de` | `#7a2e79` |
| `property`    | Property names.                                     | `#e5e7ee` | `#14161c` |
| `punctuation` | Brackets, commas and operators.                     | `#a0a6b5` | `#545b6b` |
