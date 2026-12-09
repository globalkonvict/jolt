# How to add a theme

A theme is one JSON file of colours, and optionally fonts. There are two ways to add one. Pick the first if you only want a theme for yourself. Pick the second if the theme should ship with Jolt.

## Add a theme for yourself

1. Open Settings (Cmd+, or Ctrl+,), go to Appearance, and read the path on the "Theme files" row. That is the themes folder.
2. Put a `.json` file in it. This is a complete example:

   ```json
   {
     "name": "Dusk",
     "kind": "dark",
     "colors": { "ground": "#101820" }
   }
   ```

3. Click "Reload themes". "Dusk" now appears in the Theme list.

Rules, from `parseUserTheme` in `apps/desktop/src/theme/themes.ts`:

- `name` is required. `kind` is required and is `"dark"` or `"light"`.
- Set only the tokens you want to change. Everything else comes from the built-in theme of the same kind.
- Values must be plain colours such as `#101820` or `oklch(...)`. Anything else, such as `url(...)`, is dropped.
- A VS Code colour theme also works. Drop it in the same folder.

If a file cannot be used, Settings lists it with the reason, for example "It has no "name"."

### Build on another theme

`extends` names a built-in theme by its id, and your file changes only what it sets. The kind and fonts come from that theme, so `kind` can be left out:

```json
{
  "name": "Afterglow, hotter",
  "extends": "afterglow",
  "colors": { "accent": "#ff4fd8", "glow": "#ff4fd866" }
}
```

The ids are `dark`, `light`, `afterglow`, `synthDusk`, `ultraviolet`, `nightCity` and `retrowave`.

### Choose fonts, and ship them with the theme

`fonts.code` and `fonts.ui` name font families. A family can be one that ships with Jolt (`JetBrains Mono`, `Atkinson Hyperlegible Mono`, `Atkinson Hyperlegible Next`) or one installed on the computer. Nerd Font icons work in every code font, because Jolt puts its bundled Symbols Nerd Font Mono behind it. The "Code font" setting, when filled in, wins over the theme.

To ship font files with a theme, make a folder for it in the themes folder. Name the theme file `theme.json` and put the fonts next to it:

```text
themes/
  neon/
    theme.json
    NeonMono-Regular.woff2
    NeonMono-Bold.woff2
```

```json
{
  "name": "Neon",
  "extends": "afterglow",
  "fonts": {
    "code": "Neon Mono",
    "files": [
      { "family": "Neon Mono", "file": "NeonMono-Regular.woff2" },
      { "family": "Neon Mono", "file": "NeonMono-Bold.woff2", "weight": 700 }
    ]
  }
}
```

- `file` is a plain file name in the theme's folder, ending in `.woff2`, `.woff`, `.ttf` or `.otf`, at most 16 MB. Jolt reads nothing else from the folder (ADR 0031).
- `weight` is optional (`400` when left out); `style` is optional, `normal` or `italic`.
- Fonts are read when you choose the theme. After changing a file, click "Reload themes".
- Ligatures show when the font has them, unless "Font ligatures" is off in Settings, Editor.
- Zip the folder to share the theme. Check that each font's licence allows that.

### Glow

The `glow` colour draws a soft light behind code text, as the neon themes do. It takes one of:

- a colour with some transparency, such as `#b14dff59`, so all code glows in that one colour;
- `currentColor`, so each token glows in its own colour: keywords in the keyword colour, strings in the string colour. Retrowave does this. The glow is as strong as the text, so check that your code still reads well;
- `transparent`, for no glow.

The "Glow brightness" setting (Settings, Appearance, and Toggle glow, Brighter glow and Dimmer glow in the command palette) scales whatever you choose, from 100 % (your theme as you made it) down to 0 % (no glow). There is no glow when the system asks for more contrast.

## Add a built-in theme

Built-in themes must set every token. The token names are the keys in `apps/desktop/src/theme/dark.json`. `DESIGN.md` explains what each colour is for.

1. Copy `apps/desktop/src/theme/dark.json` to `apps/desktop/src/theme/dusk.json` (or copy `light.json` for a light theme, or `afterglow.json` for one with a glow and JetBrains Mono). For a name of two words, use dashes in the file name and camelCase in the code: `solarized-dark.json`, imported as `solarizedDark`. A built-in theme may set `fonts.code` and `fonts.ui` to a bundled font; font files belong in `apps/desktop/src/styles/global.css` as `@font-face` rules, not in the theme.
2. Change `name` (what Settings shows), `kind` (`"dark"` or `"light"`) and the colours you want. Keep every key. If a colour from a published palette fails the contrast test below, keep the palette's hue and make it lighter or darker until it passes.
3. Open `apps/desktop/src/theme/theme.ts`. Add an import below the other two, and one line in `THEMES`:

   ```ts
   import dusk from './dusk.json';

   export const THEMES = {
     dark: dark as Theme,
     light: light as Theme,
     dusk: dusk as Theme,
   } satisfies Record<string, Theme>;
   ```

   The key (`dusk`) is the theme's id, saved in the settings file. Keep the `as Theme` cast: it tells TypeScript the JSON has every token. Keep `dark` and `light` first. "Match the system" switches between those two. Settings lists the new theme by itself.

4. From the repository root, run the check:

   ```sh
   pnpm verify
   ```

   When it works, the last line is `VERIFY: PASS`. A failure names a check. Read its log in `target/verify/<check>.log`.

## When the contrast test fails

`apps/desktop/src/theme/theme.test.ts` runs for every theme in `THEMES`. A failure reads like this:

```text
AssertionError: ink-muted on panel: expected 3.9 to be greater than or equal to 4.5
```

This names the pair: the text colour first (`ink-muted`), then the colour behind it (`panel`). The number is the contrast ratio. Text pairs must reach 4.5, and the `accent` focus outline 3 on `ground` and `selection`. `accent` is also used as text, so it must reach 4.5 on `ground` too. Make the text colour lighter or darker, or move the background the other way, until the ratio passes. A `syntax:keyword` name means `syntax.keyword` against `ground`. The full list of pairs is at the top of the test.

Another test fails if your theme has a missing or extra token compared with `dark.json`. Add or remove keys to match.

To run only the theme tests: `cd apps/desktop && pnpm exec vitest run src/theme`.
