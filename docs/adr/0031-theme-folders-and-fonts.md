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
- `themes.test.ts`: `extends`, fonts, and font files only in a folder with safe names.
- `theme.test.ts`: every built-in theme, the new ones included, passes the contrast checks.

## Pros and Cons of the Options

### Font names only

- Good, because no new IPC command.
- Bad, because a shared theme looks wrong until each person installs its fonts.

### `url(...)` sources

- Bad, because a theme file could make the window fetch from the network, which the privacy rule forbids, and it needs a wider CSP.

## More Information

- Theme reference: [theme tokens](../reference/theme-tokens.md); guide: [Add a theme](../how-to/add-a-theme.md).
- Nerd Fonts: <https://github.com/ryanoasis/nerd-fonts>, release v3.5.1, `NerdFontsSymbolsOnly.tar.xz`, converted to WOFF2 with fontTools without other changes.
