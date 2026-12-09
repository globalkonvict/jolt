---
name: Jolt
description: A desktop JavaScript and TypeScript scratchpad where each line's result is typeset beside it.
colors:
  plum-strip-dark: "#4b214b"
  plum-strip-light: "#5c2a5c"
  plum-strip-hover-dark: "#5a2a5a"
  plum-strip-hover-light: "#6b356b"
  strip-ink-dark: "#f6eef6"
  strip-ink-light: "#fbf7fb"
  strip-ink-muted-dark: "#d2b9d1"
  strip-ink-muted-light: "#dcc6db"
  plum-ink-dark: "#d59ad3"
  plum-ink-light: "#8b3a8a"
  plum-selection-dark: "#3a2440"
  plum-selection-light: "#e5d3e5"
  ink-night: "#0e1015"
  report-paper: "#f5f6f9"
  panel-dark: "#151821"
  panel-light: "#eceef3"
  raised-dark: "#1b1f2a"
  raised-light: "#ffffff"
  active-line-dark: "#141821"
  active-line-light: "#eef0f5"
  ink-dark: "#e5e7ee"
  ink-light: "#14161c"
  ink-muted-dark: "#a0a6b5"
  ink-muted-light: "#545b6b"
  rule-dark: "#262b37"
  rule-light: "#d7dbe3"
  rule-strong-dark: "#687083"
  rule-strong-light: "#868d9d"
  error-dark: "#ff8f86"
  error-light: "#b42318"
  error-ground-dark: "#2a1416"
  error-ground-light: "#fbeae8"
  warning-dark: "#f0c05a"
  warning-light: "#8a5300"
  warning-ground-dark: "#2a2112"
  warning-ground-light: "#fcf1dc"
typography:
  code:
    fontFamily: "Atkinson Hyperlegible Mono, Symbols Nerd Font Mono, ui-monospace, SF Mono, Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "24px"
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    fontFeature: "tnum"
  body-small:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    fontFeature: "tnum"
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    letterSpacing: "0.08em"
  page-title:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 700
rounded:
  control: "3px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "6": "24px"
components:
  button-run:
    backgroundColor: "{colors.strip-ink-dark}"
    textColor: "{colors.plum-strip-dark}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "28px"
  button-run-hover:
    backgroundColor: "{colors.plum-strip-hover-dark}"
    textColor: "{colors.strip-ink-dark}"
  button-stop:
    backgroundColor: "transparent"
    textColor: "{colors.strip-ink-dark}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "28px"
  mode-option-selected:
    backgroundColor: "{colors.plum-strip-hover-dark}"
    textColor: "{colors.strip-ink-dark}"
    height: "26px"
    padding: "0 12px"
  result-row:
    backgroundColor: "{colors.ink-night}"
    textColor: "{colors.ink-dark}"
    typography: "{typography.code}"
    height: "24px"
    padding: "0 12px"
  result-row-selected:
    backgroundColor: "{colors.plum-selection-dark}"
    textColor: "{colors.ink-dark}"
  result-row-outdated:
    textColor: "{colors.ink-muted-dark}"
  change-bar:
    backgroundColor: "{colors.plum-ink-dark}"
    width: "3px"
  panel-tab:
    textColor: "{colors.ink-muted-dark}"
    typography: "{typography.label}"
    height: "28px"
  panel-tab-selected:
    textColor: "{colors.ink-dark}"
---

# Design System: Jolt

The seed came from milestone M0, written with Impeccable's `document` seed mode. The owner's brief answered the discovery questions (BUILD_BRIEF Appendix C). This version was refreshed in M2 from the first build, the main window, after its critique and audit. The frontmatter holds the tokens with the values they ship with. It names each colour by its design name and theme (`plum-strip-dark`); the theme files name it by its role (`strip` in `dark.json`), and [docs/reference/theme-tokens.md](docs/reference/theme-tokens.md) lists those keys with their values. They live in:

- colours in `apps/desktop/src/theme/dark.json` and `light.json`;
- everything else in `apps/desktop/src/styles/global.css`.

The main window's direction contract lives in `apps/desktop/.impeccable/surfaces/src-app-tsx.md`.

## Overview

**Creative North Star: "Margin Notes on a Technical Listing"**: results are typeset as margin notes on a technical listing. The world is the printed technical report of the troff era: dense, exact, set on a strict baseline grid, printed in black ink plus one spot colour. In an Operate surface, the world lends only four things: type, palette, density and one signature move. Layout, navigation and controls stay the standard ones a developer already knows.

**Signature move: margin change bars.** troff's margin character marked changed lines with a bar in the margin. In Jolt, a thin spot-ink bar (3px) at the left edge of the results column marks every line whose value changed since the previous run. It is functional and it is the only ornament. It never shifts layout, and it hides on results from older code.

**Material character.** Paper and ink, not glass and light. Flat surfaces separated by hairline rules and by tone, never by drop shadows or blur.

**Motion grammar.** Results, change bars and state changes appear instantly. The one transition is the tree's disclosure chevron, which turns in 100 ms; under reduced motion it snaps, and the open or closed state still shows. No decorative animation.

**Imagery.** None in the app. The product's own screens are the only imagery anywhere, including the website.

**The Shared Baseline Rule.** Every result sits on the exact baseline of the line that produced it. Type size, line height and padding exist to keep that true; nothing may break it.

**Key Characteristics:**

- One plum spot ink on cool, tinted grounds, in a dark and a light theme designed together.
- Atkinson Hyperlegible Mono for everything the code produced, and Atkinson Hyperlegible Next for everything Jolt says.
- A 24px code line shared by the editor, the results column, the inspector tree and the console.
- Hairline rules and tonal steps instead of shadows.
- Margin change bars as the only ornament.

## Colors

Restrained, with a committed spot ink:

- grounds are tinted, never neutral grey and never cream;
- text is true ink;
- one plum carries the shell and the signature move;
- red and amber appear only where they carry meaning.

Dark and light are designed together as equals, and the app follows the system setting. Syntax colours live in the same theme files and keep to the same palette: plum keywords and types, green strings, blue numbers, muted comments.

### Primary

- **Plum strip** (`plum-strip-*`): the colour of a report cover.
  - Carries the top strip, which the active tab is cut out of.
  - Its hover step (`plum-strip-hover-*`) also fills the selected Live/Manual option.
- **Plum ink** (`plum-ink-*`): the spot ink on the page.
  - Used for change bars, focus rings, the active panel tab's underline and the outline of the inspected result.
  - Never used for body text or errors. Small inline text actions ("Open Settings" on the onboarding screen) may use it, so it is also tested as text.
- **Plum selection** (`plum-selection-*`): text selection, search matches, and the fill of the result open in the inspector.
- **Strip ink** (`strip-ink-*`, `strip-ink-muted-*`): text and hairlines on the strip.
  - Strip ink is also the fill of the Run button, the one solid control.

### Neutral

- **Ink night** (dark ground) and **Report paper** (light ground): the editor and results ground.
- **Panel** (`panel-*`): one tonal step off the ground. Used for the bottom panel and the status line.
- **Raised** (`raised-*`): the one surface above the panel. Reserved for floating surfaces (the M3 command palette).
- **Active line** (`active-line-*`): the editor's current line and hover rows. It is a whisper of tone, never a state anyone must read.
- **Ink** and **muted ink** (`ink-*`, `ink-muted-*`):
  - Ink is body text.
  - Muted ink is line numbers, labels, sources, and results from older code (set in italic as well).
- **Rule** and **strong rule** (`rule-*`, `rule-strong-*`): hairlines between panes and rows, and control borders.

### State

- **Error red** with its **error ground**: uncaught errors, syntax errors, failed asserts and `console.error`, in the results column, the console, the editor's error band and the status line.
- **Warning amber** with its **warning ground**: `console.warn` and runtime warnings.

### Named Rules

**The One Ink Rule.** Plum is the only hue in the chrome. If a second hue appears, it must be an error or a warning.

**The AA Both Ways Rule.** Every text and focus colour pair meets WCAG 2.2 AA in both themes. `apps/desktop/src/theme/theme.test.ts` measures it:

- text pairs at 4.5:1 or more, including plum ink and every syntax colour on the ground;
- the plum outline at 3:1 against the ground and the selection.

**The Current or Not Rule.** A result from older code is never shown at full strength. It turns muted italic, still readable at AA, and loses its change bar. A syntax error is always current and always full strength.

## Typography

**Code Font:** Atkinson Hyperlegible Mono (with Symbols Nerd Font Mono, then ui-monospace, SF Mono, Menlo, Consolas)
**Interface Font:** Atkinson Hyperlegible Next (with system-ui)

**Character:** One family in two cuts. The mono's 0/O, 1/l/I and quote forms are distinct by design, so values are unambiguous. The sans, from the same family, makes chrome and code read as one system. Both are bundled as Latin subsets under the SIL OFL 1.1 (ADR 0018).

**Theme fonts (ADR 0031).** A theme may swap the code or interface font. The neon themes (Afterglow, Synth Dusk, Ultraviolet, Night City, Retrowave) set the code font to JetBrains Mono, bundled for its ligatures, which the "Font ligatures" setting can turn off. Symbols Nerd Font Mono sits behind every code font only to draw Nerd Font icons the code prints; its `unicode-range` covers those icons alone, so it never replaces a letter. Whatever the font, the code line stays 24px, so results keep their baselines.

### Hierarchy

- **Code** (400, 14px, 24px line): the editor, results, the inspector tree and console output. Italic only for comments and for outdated results; bold only for function names.
- **Body** (400, 13px): interface text, such as the tab title, the runtime menu and buttons.
- **Body small** (400, 12px): the status line, the inspector's source note and the stepper.
- **Label** (700, 11px, 0.08em tracking, capitals): panel tabs, the inspector's "LINE 9" head, and the section heads of settings, onboarding and sheets, set like a manual's section heads. Also the column heads of tables whose heads are Jolt's own words (the packages panel, the benchmark). A table of the user's data shows its keys in the mono exactly as written (the Constant Width Rule).
- **Page title** (700, 20px): the one title of a full page, Settings or onboarding (added in M3; the code window has none on screen).

### Named Rules

**The Constant Width Rule.** Anything the user's code produced is set in the mono. Anything Jolt says about it is set in the sans.

**The Tabular Figures Rule.** Every number is set in tabular figures (`font-variant-numeric: tabular-nums` on the body), so timings, counts and line numbers align.

## Layout

The window has four bands, top to bottom:

1. The top strip (40px).
2. The workspace: editor and results side by side at 3:2.
3. The bottom panel: a 28px bar that opens to 38% of the window, never under 120px.
4. The status line (24px).

The window opens at 1200×760 and can shrink to 720×420.

The editor and the results column share one 24px line grid and one vertical scroll. The results column moves with the editor's scroll, and renders only the rows in view. Chrome is tight; code is generous.

Spacing follows a 4px scale: 4, 8, 12, 16 and 24px. Panels collapse. Nothing is modal unless it must be: sheets (the palette, environment variables, snippets, benchmark) are native modal dialogs that close with Escape.

**The 24px Line Rule.** One code line is 24px everywhere it appears. Result rows, tree rows and logpoint dots stack line by line, so this height is also what makes each of them a full WCAG 2.2 target (SC 2.5.8).

## Elevation & Depth

Flat. Depth comes from tone and hairline rules:

- the panel ground is one step off the editor ground;
- hairlines (1px) separate panes and rows.

No shadow exists in the shipped code. Sheets (the palette, shortcuts, snippets, environment variables, compare and benchmark) are the one floating surface. They sit on the raised ground with a hairline. A sheet with no Close or Cancel of its own has a quiet X at the top right.

**The Paper Rule.** If a surface needs to look lifted, give it the next ground tone and a hairline, not a shadow.

## Shapes

Square-shouldered:

- controls have a slight curve (3px);
- panes, rows, rules and the selection outline are square;
- change bars are 3px wide and square-ended.

No pills, no large rounded cards.

## Components

### Buttons

- **Run** is the strip's one solid control.
  - Strip-ink fill and plum text, bold.
  - 28px tall with 12px side padding.
  - On hover it inverts to the plum hover step with strip-ink text.
- **Stop** is outlined in muted strip ink with a transparent fill.
  - Disabled (55% opacity) unless a run is going.
  - Its title names its shortcut.
- **Onboarding's Install** is that screen's one solid control: ink fill with ground text. Run is not on that screen.
- **Focus:** a 2px ring in plum ink. Inside the strip, the ring is strip ink.

### Mode switch (Live / Manual)

- A radio group in a hairline frame on the strip.
- The selected option is state, not an action: the plum hover fill, a 2px strip-ink underline, and bold text.
- It must never look like Run.

### Result rows

- Each row is a full-width, 24px button in the code font, on its line's baseline.
- Tone follows the kind:
  - values and console output are ink (muted is kept for outdated rows and agreeing compare cells);
  - errors (runtime, syntax, failed asserts, `console.error`) are error red on the error ground;
  - warnings are amber.
- The inspected row takes the plum selection fill with a 1px plum outline.
- Rows from older code are muted italic, with no change bar.
- Each row's title carries its full text and notes, because rows are cut to fit. An error row shows its message without the class name ("TypeError: "), which the red already says.
- The column is one tab stop; Up and Down move between rows.

### Editor marks

- **Error line:** the error ground across the line, and a wavy error underline from the first character to the end.
- **Missing package:** an amber wavy underline under the import's specifier, titled with where to install it.
- **Kept benchmark selection:** the selection plum, until the benchmark sheet closes or the command runs again with nothing selected.
- **Empty editor:** one muted line saying what to type.

### Margin change bar (signature)

A 3px plum bar at the left edge of the results column, inset 2px top and bottom, beside each value that changed since the previous run. Screen readers hear "changed since the last run" in the row's name instead.

### Bottom panel

- Panel tabs (Console, Inspector, Packages, Terminal) use the label type; the selected tab is ink with a plum underline.
- **Collapsed:** the bar shows the latest console entry or syntax error with its line, in its tone, muted italic when outdated.
- **Inspector:** starts with a "LINE N" label head and a muted source note, then viewer tabs (Table, JSON, Response, Tree; only those that apply) over the chosen viewer, by default a WAI-ARIA tree on the 24px grid. An open node shows a short summary (`Array(120)`, `Map(2)`) instead of repeating its children.
- **Terminal:** a quiet toolbar in body-small type (a labelled shell select, Restart and Clear as hairline buttons, and the way out, "`` Ctrl+` `` returns to the code", in muted ink at the right) over the terminal on the code ground, in the code font. Its colours are the theme's tokens: ink on ground, the selection token, and ANSI colours from the error, warning and syntax tokens, so every theme dresses it. A shell that ended or failed is said in a line under the toolbar, failures in error red on the error ground. Focus shows as the plum ring inside the terminal's edge. The shell keeps Escape and Tab; `` Ctrl+` `` is the one way out.

### Tab strip

- Tabs past the strip's width are counted at its ends ("+3") in strip-ink muted. A click brings in the nearest hidden tab.
- Settings, once opened, is the last tab: a gear and the word, in the sans because it is Jolt's own word and not a file name. It is never saved with the session.

### Status line

- One live region in body-small type on the panel ground.
- When focus arrives in the editor by Tab, it says how to leave: Escape, then Tab.
- It says what the run did and what to do next: finished, finished with an error at line N, stopped and why, syntax error, or edited since the last run.
- Failures are set in error red. The runtime and the mode follow on the right.
- It ends with **Commands** and the palette's shortcut in the mono: a quiet text button, like the folder, that opens the palette for mouse users and teaches its key. Its title lists every palette shortcut. It sits here, not on the strip, because the strip is kept for the tabs and the run controls.

## Website

The website uses the app's tokens and fonts and adds none (ADR 0027). `apps/website/src/lib/tokens.ts` writes the same colour properties from the app's theme files at build time. The landing page follows the system's dark or light setting with no script. Its direction contract is `apps/website/.impeccable/surfaces/src-pages-index-astro.md`.

### Landing page

The landing page is the cover of a technical report.

- **The sheet.** A main column and a 20rem margin column, with a 2rem gutter on each side of a 1px hairline rule between them. The page is at most 80rem wide.
- **Margin notes.** Results from recorded runs and short notes sit in the margin, on the same 24px lines as their code. They are the website's version of the results column.
- **Running head.** The app's plum strip, with four links: Jolt, Docs, Download, Source. The foot is a panel-ground band with a top hairline.
- **Parts.** Each part after the cover opens with a hairline rule across the sheet.
- **Captions.** Figures, listings and Table 1 have numbered captions below them, in muted ink on the 24px line. Figure 1 is the real app screenshot. Figures 2 and 3 run one per row at near capture size so their text can be read.
- **Live demo.** "Try it in this page" swaps Figure 1 for the demo iframe in the same 16:10 box, so nothing shifts. Without JavaScript it is a link to the demo page.
- **Listings.** Code is in the main column in the mono at 14px. Each result is in the margin on the same line. Errors use error red. Counts are 12px muted ink.
- **Table 1.** Runtimes side by side. A plum change bar (3px) marks each line where they differ, as the app does.
- **Table 2.** The measured numbers from `docs/measurements.json`: name, the number in the mono, and a muted note on what it includes. Its caption carries the machine, date, runtime and commit, because the site shows no figure without them.
- **Actions.** "Try it in this page" is the one solid control, with the strip fill and strip ink. The other actions are outlined with a strong rule. All are 44px tall with a 3px curve.

### Website type

- Body prose is 17px on 28px lines. This is a cited exception to the 24px line: reading text needs the extra leading (surface brief amendments). Notes, listings, captions and results stay on 24px.
- The title is 700 and runs from 40px to 68px, with tight leading (1.04) and -0.025em tracking, in at most 15 characters per line.
- The lede is 20px on 32px lines. Section heads are 30px on 36px lines.
- Notes and captions are 15px. Note and table heads use the label style: 12px, 0.08em tracking, capitals.
- Numbers are tabular, as in the app.

### Narrow screens

Under 60rem the page is one column, and the margin rule is hidden.

- Notes follow the text they annotate. Each result follows its code line.
- Figure 1 becomes the welcome listing, because the screenshot cannot be read at phone width. The live demo opens as its own page.
- Table 1 becomes one block per line, with a change bar on the block. Each answer is labelled with its runtime.

### Motion

The one animation is the live demo fading in from 40% opacity over 320 ms. It runs only when the visitor has not asked for reduced motion. Everything else is instant.

### Docs pages

The Starlight docs pages take their colours from the app's tokens. `apps/website/src/styles/starlight.css` maps each Starlight variable by role, once, so both themes are right.

- Greys run from ink to the ground. The accent is the plum strip, and links and accent text use plum ink.
- The header is the plum strip, and everything in it reads the strip's inks.
- The current sidebar item uses the strip, the way the app selects a tab.
- Notes, tips and asides use plum ink. Cautions use warning amber and dangers use error red.
- Focus is a 2px plum ink ring, and strip ink inside the header.

### Not canonized

The note and table heads set in capitals follow the app's label style and are not a new kicker. No kicker, eyebrow or glyph icon is part of this system.

## Do's and Don'ts

### Do

- **Do** keep every result on its line's baseline, on the 24px line.
- **Do** use plum ink for change bars, selection, focus and the inspected result, and nowhere decorative.
- **Do** set every number in tabular figures.
- **Do** design each colour pair for both themes at once and add it to the contrast test.
- **Do** mark results from older code as outdated (muted italic) rather than leave them looking current.
- **Do** theme the parts the browser draws: text selection, scrollbars, the caret and focus rings.

### Don't

- **Don't** use gradients, glows, glass, blur or drop shadows.
- **Don't** use oversized rounded cards, pills, or emoji as icons; icons come from Lucide at one stroke weight.
- **Don't** use marketing illustration, in the app or on the website.
- **Don't** wear a terminal or IDE costume (prompt glyphs, function-key bars, editor-clone chrome), and don't imitate another playground's look.
- **Don't** give a second control the solid fill of Run.
- **Don't** build a settings screen that looks like an admin-template form.
