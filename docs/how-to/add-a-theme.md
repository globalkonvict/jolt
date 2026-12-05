# How to add a theme

A theme is one JSON file of colours. There are two ways to add one. Pick the first if you only want a theme for yourself. Pick the second if the theme should ship with Jolt.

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

## Add a built-in theme

Built-in themes must set every token. The token names are the keys in `apps/desktop/src/theme/dark.json`. `DESIGN.md` explains what each colour is for.

1. Copy `apps/desktop/src/theme/dark.json` to `apps/desktop/src/theme/dusk.json` (or copy `light.json` for a light theme). For a name of two words, use dashes in the file name and camelCase in the code: `solarized-dark.json`, imported as `solarizedDark`.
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
