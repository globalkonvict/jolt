---
status: accepted
date: 2026-12-09
decision-makers: orchestrator
---

# 0031: Themes can bring fonts, from the app or from a theme folder

## Context and Problem Statement

People asked for themes that change more than colours: neon dark themes with a glow, code fonts with ligatures, and Nerd Font icons. A theme was one JSON file of colour tokens laid over the built-in theme of its kind (ADR 0005, ADR 0021). It had no way to name a font or ship one, and the window's Content Security Policy allows fonts only from the app itself (`font-src 'self'`).

## Decision Drivers

- Extending a theme stays one JSON file; a theme with its own fonts is one folder.
- No network: a theme must never make the window fetch anything (the privacy rule).
- The window reads no file it was not meant to; the IPC surface stays narrow.
- Results stay on their lines: a font must not change the code line height.
- Bundled fonts cost nothing for people who never use them.

## Considered Options

- A theme names font families only, and the user installs the fonts on the computer.
- A theme names font families, and a theme folder may carry font files that the window reads through a narrow IPC command and loads with the `FontFace` API.
- Allow `url(...)` font sources in theme files, with a wider `font-src`.

## Decision Outcome

Chosen option: font families plus font files in theme folders, read through IPC.

- A theme may have `fonts: { code, ui, files }`. `code` and `ui` are family names, set as `--theme-font-code` and `--theme-font-ui`. The "Code font" setting still wins over the theme.
- A theme may `extends` any built-in theme by id; its kind and fonts come with it.
- A theme folder (`themes/<name>/theme.json`) may list `files`. The window asks for each with `theme_font`, which reads only `<folder>/<file>` one level down in the themes folder: a plain file (not a link), ending in `.woff2`, `.woff`, `.ttf` or `.otf`, at most 16 MB. The bytes become a `FontFace`, so no URL is fetched and the CSP is unchanged.
- A new colour token, `glow`, draws a soft text shadow behind code. It is `transparent` in Dark and Light.
- The app bundles JetBrains Mono (OFL-1.1, through Fontsource) for ligatures, and the Symbols Nerd Font Mono from Nerd Fonts 3.5.1 behind every code font. Both are `@font-face` rules, which a browser reads only when text uses them; the Nerd Font has a `unicode-range` of its icons only.
- Ligatures follow a setting ("Font ligatures", on by default) through `--code-ligatures`.
- Four built-in dark themes use this: Afterglow, Synth Dusk, Ultraviolet and Night City.

### Consequences

- Good, because a theme with its own font is a folder someone can zip and share, and needs no install step.
- Good, because the line height is still `--code-line`, so any font keeps results on their lines.
- Bad, because the installer grows by about 1.4 MB: 1.2 MB of Nerd Font symbols and about 0.2 MB of JetBrains Mono.
- Bad, because some Nerd Font icon sets (Codicons, Font Awesome) are under CC BY 4.0, which is not on the npm licence allow-list (BUILD_BRIEF section 9.3). They need attribution, which `THIRD_PARTY_NOTICES.md` carries from the font's `NOTICE`. The owner should confirm this before the next release.

### Confirmation

- `appdata.rs` tests: theme folders are listed, and `theme_font` refuses paths outside a theme folder, other file types and links.
- `themes.test.ts`: `extends`, fonts, and font files only in a folder with safe names; a `currentColor` glow; the glow brightness reaching `--glow-amount`.
- `glow.test.ts`: Toggle glow, Brighter glow and Dimmer glow. `e2e/glow.spec.ts`: the computed shadow in Chromium and WebKit, on and off, per token, and with more contrast.
- `theme.test.ts`: every built-in theme, the new ones included, passes the contrast checks.

### Amendment, 2026-12-09: per-token glow and glow brightness

People asked for a synthwave theme whose code glows like neon, each token in its own colour, and for a way to dim the glow or turn it off.

- `glow` may be the keyword `currentColor`. The editor and the results column set the shadow on every element rather than letting it inherit: Chromium and WebKit both resolve `currentColor` inside `color-mix()` on the element that declares it, so an inherited shadow would take the line's colour, not the token's. Retrowave, a fifth neon theme, uses this.
- The shadow is one shared custom property, `--code-glow` in `global.css`: a tight core (`0 0 1px`) and a soft halo (`0 0 0.6em`), both `color-mix(in srgb, var(--color-glow) var(--glow-amount), transparent)`. Mixing with `transparent` scales only the alpha, so a theme's glow keeps its hue at every brightness. The two layers were tuned on screenshots in Chromium and WebKit; they keep the single-colour themes close to how they looked with the old one-layer shadow.
- A setting, "Glow brightness" (`appearance.glow`, 0 to 100 in steps of 10, default 100), becomes `--glow-amount`. 100 is the theme as its author made it, so nobody's theme changed when the setting arrived; 0 draws nothing, the static look. The palette has Toggle glow, Brighter glow and Dimmer glow.
- With `prefers-contrast: more`, `--code-glow` is `none`.
- `color-mix()` needs Safari 16.2. In Safari 16.0 and 16.1 the property's value is invalid when it is used, so `text-shadow` falls back to `none`: code shows with no glow, never broken. This was checked by replacing `color-mix` with an unknown function in both engines: the computed shadow was `none` and the editor drew the same pixels as with no glow.

## Pros and Cons of the Options

### Font names only

- Good, because no new IPC command.
- Bad, because a shared theme looks wrong until each person installs its fonts.

### `url(...)` sources

- Bad, because a theme file could make the window fetch from the network, which the privacy rule forbids, and it needs a wider CSP.

## More Information

- Theme reference: [theme tokens](../reference/theme-tokens.md); guide: [Add a theme](../how-to/add-a-theme.md).
- Nerd Fonts: <https://github.com/ryanoasis/nerd-fonts>, release v3.5.1, `NerdFontsSymbolsOnly.tar.xz`, converted to WOFF2 with fontTools without other changes.
