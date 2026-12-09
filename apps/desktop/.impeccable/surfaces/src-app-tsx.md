---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Surface brief: main window

Scope: the desktop app's main window (editor, aligned results, console, top strip, status line). Visitor mode: Operate. Build path: code-led (Operate surfaces build in code).

Audience and job: a JavaScript or TypeScript developer testing an idea in seconds, beside their editor and terminal. Task: type code, read each line's result on the same line, spot what changed, fix errors, move on. Constraints: PRODUCT.md (WCAG 2.2 AA in both themes, keyboard-complete, no layout shift when results arrive, bundled fonts, WebKit and Chromium webviews).

Decision record: Impeccable direction roll ran degraded (telemetry off, so no catalog challengers and no quality-bar boards). No decision page was served: the owner's brief (BUILD_BRIEF section 8.2) instructs answering Impeccable's questions from its Appendix C instead of waiting, so the assigned direction was taken unattended.

## Direction contract

THESIS: Results are typeset as margin notes on a technical listing: the value column shares the code's baseline grid, and change bars mark what moved. It refuses the category default of an editor-clone shell with ghost-text results floating after the code, and the notebook of cells.

OWN-WORLD: The printed technical report of the troff era. Cool report-paper ground in light, deep ink-black ground in dark, never cream and never neutral grey; true ink text; one plum spot ink, as on a report cover, carrying the top strip, selection, focus and change bars; red and amber only for errors and warnings. Constant-width type for code and values, a legible sans for chrome, panel labels set as bold tracked capitals like manual section heads, tabular figures everywhere.

STORY: The developer types; within a moment each line's value appears on that line's baseline in the right column; a margin bar shows which values changed since the last run; an error appears in plain words at its line and in the console; they adjust and carry on, never waiting and never hunting.

FIRST VIEWPORT: Top strip in plum spot ink: tabs at left, runtime name and version, live or manual mode, Run (primary, Cmd/Ctrl+Enter) and Stop at right. Below, editor left (about 60%) and results right (about 40%) on one shared baseline grid, divided by a narrow margin gutter where change bars sit. Console collapsed to a one-line bar at the bottom showing the latest entry and its line. Status line: run time, runtime, mode.

FORM: Candidate 6 of 7 on the resonance-ordered list: printed technical-report typesetting (troff era); signature move: troff margin change bars (`.mc`) as value-changed markers. seed:9a7b956fd7539b59

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved decisions

- Exact colour values for both themes (resolved in M2 with measured WCAG 2.2 AA contrast).
- Type scale and editor line height (resolved in M2 against real snippets).
- Icon set (open-licensed, subset; chosen in M2).

## Shape brief (M2 build)

`/impeccable shape` for the main window, run before any of it was built. No interview took place: the owner's brief (BUILD_BRIEF section 8.2) and this run's goal ("do not wait for human input") say to answer from Appendix C and decide. Everything below is an assumption on that basis, open to correction at the M5 design pass.

1. **Job and audience.** Operate mode. A developer beside their editor and terminal tries an idea: types, glances right, reads the value on the same line, fixes, moves on. Sessions are seconds to minutes, many times a day, often on a laptop screen in dark mode.
2. **Outcome and proof.** Success is never waiting and never hunting: each value sits on its line's baseline, an error says what happened at its line, and the console names the line that wrote each entry. Product truth no neighbour claims: results come from the user's own Node.js, Bun or Deno, named with its version in the top strip.
3. **Selected direction.** The established world in the direction contract above, unchanged. Interaction thesis: one vertical scroll owns code and results; the results column follows the editor and never moves on its own. Focal moment: a value appearing on its line, with a plum change bar when it differs from the previous run.
4. **Scope and boundaries.** Production-ready main window: top strip (file name standing in for tabs until M3, runtime picker, live or manual switch, Run, Stop), editor, change-bar gutter, results column, bottom panel with Console and Inspector, status line. Not in M2: tabs, settings screen, palette, onboarding (M3). Anti-goals: ghost text after the code, cells, a sidebar file tree, modal dialogs for anything in this list.
5. **States and ranges.** Code from 1 to a few thousand lines; values from `1` to 10,000-item arrays (previews are capped by the harness); console from none to thousands of entries (render the latest and keep it scrollable). States: idle with no run yet; running (Stop enabled, status line says running); finished (duration in the status line); stopped by the user, by timeout, by output flood or by a crash (said plainly in the status line and the console); syntax error (shown at its line; previous results stay dimmed and marked outdated, never shown as current); no runtime found (inline message with what to do; full onboarding in M3); browser preview with no recording for the current code (said plainly).
6. **Interaction and layout.** Editor about 60%, results about 40%, both on the code's line grid. The results column shows one line per source line: the latest value, a count when a loop produced several, and an error in red at its line. Clicking a value, or pressing Enter on it, opens it in the Inspector, an expandable tree that fetches more of a truncated value on demand. The console collapses to a one-line bar showing the latest entry and its line, and expands to a panel. Results of a new run replace the previous run's in one swap, so values never flicker while typing. Every control is a standard button, select or tab, reachable by keyboard with a visible plum focus ring.
7. **Constraints and open decisions.** Tokens as custom properties; dark and light designed together and measured for WCAG 2.2 AA; bundled Atkinson Hyperlegible Mono and Next; Lucide icons (ISC) for the few icons needed; no layout shift when results arrive; WebKit and Chromium webviews. A builder must not invent: extra panes, new navigation, decorative motion.

## Shape brief (M3 surfaces)

`/impeccable shape` for the M3 surfaces (settings, packages panel, onboarding), plus the smaller surfaces that share their language: the tab strip, command palette and shortcuts reference, snippets, the environment editor, the project folder, and the missing-package prompt. It ran on 2026-12-04, before any of them was built. As in M2, nobody was interviewed: BUILD_BRIEF section 8.2 and the goal say to answer from Appendix C and decide. Everything here is an assumption on that basis, to be corrected in the M5 design pass.

1. **Job and audience.** Operate mode throughout. The same developer as the main window, now doing the jobs around the code:
   - opening a second tab;
   - adding a package;
   - pointing a tab at a project;
   - setting an API key;
   - changing the font size;
   - installing a runtime the first time.

   Each is visited for seconds, then they go back to code. Success is getting back to the editor without having read more than one line of instructions.
2. **Outcome and proof.** Product truths these surfaces show and no neighbour claims:
   - settings are a readable file, so the settings page shows each setting's key in the mono, as a manual lists an option's flag;
   - packages install into Jolt's own folder with the user's own npm or Bun, never globally, with install scripts off;
   - the Node.js Jolt installs comes from nodejs.org, is checked against its published SHA-256, and goes into Jolt's own folder with no admin rights and no `PATH` change.

   Each surface states its truth in one plain sentence, at the place it matters.
3. **Selected direction.** The established world, unchanged: margin notes on a technical listing, the troff-era report, plum spot ink, the 24px line. Each new surface borrows one part of the printed manual it belongs to:
   - **Settings** is a manual's OPTIONS section, not a form:
     - a section index on the left, like a report's contents;
     - on the right, each setting is a row on the grid, with its label in the sans, its key (`editor.fontSize`) in muted mono under it, its help in body-small, and the control at the right edge;
     - section heads are bold tracked capitals;
     - no boxes, no cards, no field borders heavier than a hairline;
     - changes apply at once, and a closing line names the settings.json path.
   - **Onboarding** is a report's title page: the product name, one sentence on what is missing, then the recommended install and the alternative (planned as a numbered procedure of three steps; the M3 critique found the numbers read as a sequence, so they were dropped). It is the only screen without Run, so its install button may take the solid fill; one solid control per screen still holds.
   - **Floating sheets** share one frame: the palette, the shortcuts reference, snippets and the environment editor. A sheet is the raised ground with a hairline, anchored under the strip and never shadowed (the Paper Rule). Escape closes it and focus returns to where it was. There is one sheet primitive, not four designs.
   - **The packages panel** is a third bottom-panel tab beside Console and Inspector:
     - an add line at the top;
     - one 24px row per package: name in the mono, the range asked for, the installed version in tabular figures, then Update and Remove as quiet text buttons;
     - a footnote naming the folder and the package manager, and saying that install scripts are off.

   Focal moments:
   - **Settings:** typing in its search narrows the rows in place.
   - **Onboarding:** the install's progress line counts megabytes in tabular figures and ticks off checking, downloading, verifying and unpacking like a procedure.
4. **Scope and boundaries.** Production-ready and keyboard-complete:
   - **Tab strip:** tabs, new tab, close, inline rename, overflow by scrolling.
   - **Command palette** with every command, and the **shortcuts reference** generated from the same registry.
   - **Settings page** for every registry entry, including the theme list with user themes and the themes-folder path.
   - **Packages panel.**
   - **Missing-package prompt:** in the console bar and at the top of the console, in amber, with an Install button. With auto-install on, it says what it is installing instead.
   - **Snippets sheet:** search, a preview, insert, open in a new tab, save the current tab, import, export, delete.
   - **Environment sheet:** per tab, written as `.env` text, with a `.env` file row and a list of the global names it inherits. Global variables have their own sheet, reached from settings and the palette.
   - **Project folder:** shown in the status line as the folder's base name, with the full path in its title. Opened with "Open folder…" (Cmd/Ctrl+O).
   - **Onboarding:** its states, progress, cancel, error and retry.

   Anti-goals:
   - a settings form of stacked boxed inputs;
   - modal confirmations for reversible actions (Remove asks nothing, because a package can be installed again);
   - a sidebar;
   - a file tree;
   - a welcome tour;
   - icons as decoration;
   - a second floating style.
5. **States and ranges.**
   - **Tabs:** 1 to 30, with names from `a.ts` to 60 characters, cut with an ellipsis and full in the title.
   - **Settings:** 26 today and growing, in 7 sections. Search matching nothing says so.
   - **Packages:** none (an empty line saying how to add one), up to about 100. Busy states read "Installing zod…" and "Removing lodash…". A failure shows the package manager's last lines in the mono, in error tone. No package manager is explained in one line.
   - **Onboarding:**
     - nothing found;
     - only too-old runtimes found, listed with the minimum each needs;
     - scanning;
     - installing, through checking, downloading, verifying and unpacking, with cancel;
     - cancelled, which says nothing was kept;
     - failed, which shows the message and Try again;
     - done, which goes straight to the editor with the welcome tab.
   - **Snippets:** none (says where the folder is) up to a few hundred.
   - **Environment:** empty up to about 50 variables. Lines it cannot read are marked at their line.
   - **The browser preview** shows all of these from stand-ins. `?runtimes=none` opens onboarding.
6. **Interaction and layout.**
   - **Settings** replaces the workspace (editor and results) and keeps the strip and status line. It opens with Cmd/Ctrl+, the palette or the menu, in a tab of its own at the end of the strip (changed on 2026-12-09; it was a screen with no tab). Opening it again shows that one tab and puts the keyboard in its search. Escape and the page's "Back to code" go to the code like switching tabs, leaving the tab open; its ×, Delete or Cmd/Ctrl+W close it.
   - **Sheets** open under the strip, about 640px wide, at most 560px high and never past the window; the sheet scrolls and its action row stays pinned. While a form holds unsaved text, a click outside does nothing.
   - **The palette** opens with Cmd/Ctrl+Shift+P or Cmd/Ctrl+K. It filters by words and initials. Up and Down move, Enter runs. Each row shows the title, then its section muted, then the shortcut at the right in the mono.
   - **Tabs** form a WAI-ARIA tablist in the strip:
     - the selected tab is cut from the ground below it (as built, following DESIGN.md's ground rather than the mode switch's selected style first planned here);
     - the close button shows on the active tab and on hover or focus;
     - double-click or F2 renames in place;
     - Cmd/Ctrl+T opens a tab, Cmd/Ctrl+W closes one, Cmd/Ctrl+Shift+T reopens the last closed one, and Ctrl+Tab and Ctrl+Shift+Tab cycle. The planned Cmd/Ctrl+1 to 9 jump was dropped: the palette and cycling cover it.
   - **Saving:** Cmd/Ctrl+S is Save (it formats when format-on-save is on; everything else autosaves); Save as snippet is Cmd/Ctrl+Shift+S.
   - **The packages panel's** add line takes `name` or `name@version`, and several separated by spaces. Enter installs.
   - **Onboarding** replaces the workspace. The strip shows the product and no Run. After the M3 critique it is not numbered: the recommended install comes first, then "Or install one yourself" with the install pages and Scan again, each under a manual's section head. Focus moves with the control that replaces the one clicked (Install and Cancel), and success is said in the status line of the code window.
   - **Motion:** none beyond the existing quick colour change. Sheets appear at once and respect reduced motion.
7. **Constraints and open decisions.** These are fixed:
   - The tokens and type stay as they are. New colour pairs go into the contrast test in both themes.
   - Lucide icons at one stroke weight, only where a word will not fit: close ×, new tab +, back. The Settings tab's gear, beside its word, was asked for by the owner.
   - Every string goes in `strings.ts`.
   - Every surface is keyboard-complete and named for screen readers.
   - Sheets are dialogs with a focus trap and return focus when closed.
   - The settings page and the shortcuts reference are generated from their registries.
   - External links (runtime install instructions) open through a Rust command that accepts only the listed URLs.

   A builder must not invent:
   - a second floating style;
   - new colours;
   - decorative empty-state art;
   - a confirmation dialog;
   - a sidebar.

### After the M3 critique and audit (2026-12-04)

Critique 24/40 (dual-agent, T-011 and T-012) and audit 16/20; every P0 to P2 finding was fixed. Decisions that change the plan above:

- The packages panel is a listing at its content's width, with visible column heads (Package, Asked for, Installed); the busy line sits beside the add field, so rows never move.
- The missing-package prompt sets package names in the mono and the sentence in the sans, and its Install button stays in place while busy.
- Successes (a snippet saved, Node.js installed) show in plain ink in the status line until the next edit; notices stay for problems.
- Settings search also finds the rows that act (theme files, global variables, detected runtimes) and other words for a setting (dark finds Theme); the first Escape clears the search.
- Page titles use one title step (20px, bold), recorded in DESIGN.md.
- Left for M5: an overflow marker on the tab strip, a current-section marker in the settings index, Run staying live while Settings shows, and the missing-package prompt on the import line itself.

## Shape brief (M4 surfaces)

`/impeccable shape` for the M4 surfaces, run on 2026-12-04 before any was built:

- runtime compare;
- the output viewers (table, JSON, response) in the inspector;
- `console.table` and console groups;
- the Deno permission switches.

As before, nobody was interviewed. The answers come from Appendix C, ADR 0024 and the M2 and M3 briefs, and are assumptions for the M5 design pass.

1. **Job and audience.** Operate mode. The same developer, now asking questions the plain listing cannot answer:
   - "does this behave the same on Bun?";
   - "what is in this array of rows?";
   - "what did that endpoint send back?";
   - "why did Deno refuse that?".

   Each answer is read in seconds, beside the code that asked.
2. **Outcome and proof.**
   - Compare: the lines where the runtimes disagree are found without reading the ones where they agree.
   - Viewers: a structured value reads in its own shape (rows as a table, a response as status, headers and body) without leaving the inspector.
   - Product truth: the response body is shown without taking it from the code (ADR 0024); the panel can say so.
3. **Selected direction.** The established world, unchanged: a technical listing with margin notes, plum spot ink, the 24px line, hairlines and tone, no shadows.
   - **Compare is a side-by-side listing, the way a report prints parallel columns.**
     - A compare bar of one line height sits above both editor and results, like a table head:
       - on the editor side, "COMPARE" in label caps, the number of lines that differ, and a Stop comparing button;
       - over the results, one label-caps head per runtime (name and version), aligned to its column.
     - Editor and results move down together, so the Shared Baseline Rule holds.
     - The results column splits into two or three equal columns with hairline rules between.
     - A line where the runtimes agree is printed once per column in muted ink. A line where they disagree gets the warning ground across all columns, and its values in full ink, so the eye lands only on differences. The tab's own runtime is the first column; its rows stay the focusable result rows of M2, and their accessible names carry every runtime's value and the word "differs".
     - Focal moment: switching compare on, the lines that differ light up and the bar counts them.
   - **Viewers are views of one value, chosen in the inspector head.**
     - When more than the tree applies, a row of label-caps tabs sits in the inspector head after "LINE 9": TABLE · JSON · RESPONSE · TREE.
     - The most specific viewer opens first, and the choice holds while the same line is inspected.
     - The table is a listing like the packages panel: label-caps column heads, 24px rows, cells in the mono, a muted index column, hairlines between rows, sideways scroll for wide rows.
     - JSON is the same value tree as everywhere, built from the parsed text: not a second tree design.
     - The response reads like a report:
       - the status in bold mono (2xx in ink, 4xx and 5xx in error tone, 3xx muted), then the URL in muted mono;
       - a HEADERS section head over a two-column list (names muted);
       - a BODY section head, then the body as a JSON tree when it is JSON, or wrapped mono text otherwise;
       - one muted sentence for a body still reading, cut short, binary, or read by the code first.
   - **Console methods print as a terminal would, set as a listing.**
     - `console.table` prints the same table component inline in the console.
     - A group is a header row with the tree's disclosure chevron, its entries indented one step per level with a hairline guide. `groupCollapsed` starts closed.
     - `count`, `time` and `assert` already print as lines: assert in error tone, a missing timer as a warning.
   - **Deno switches are settings rows** in Runtimes, generated from the registry like every setting. The status line adds "Limited permissions" after the runtime when a Deno tab has any switch off. Its title names what is off, and a click opens Settings on those rows.
4. **Scope and boundaries.**
   - **Compare:**
     - "Compare runtimes…" in the palette and the Run menu opens a sheet. It lists the supported runtimes as checkboxes; the tab's own is checked and fixed, and at most two more can be added.
     - "Stop comparing" is in the palette, the menu and the compare bar.
     - Compare is saved with the tab, and Stop stops every runtime.
   - **Viewers:**
     - table for arrays of objects or arrays;
     - JSON for strings holding a JSON object or array, and for JSON bodies;
     - response for `fetch` responses;
     - the tree for everything, always last.
     - The viewer registry is the section 7 extension point, with its one-page guide written in M6.
   - **Console:** tables and groups as above; tables in the console honour `console.table`'s column list.
   - **Anti-goals:**
     - a diff viewer with plus and minus lines;
     - charts;
     - a separate response window;
     - colour-coded runtimes, since a runtime is not a category;
     - shadows or cards around tables;
     - a per-tab permission popover.
5. **States and ranges.**
   - **Compare:**
     - two or three runtimes, from 1 to a few thousand lines;
     - a runtime still running shows its column as the M2 pending state;
     - a runtime that fails to start shows the reason in its column head's title and in the status line;
     - all lines equal says "No differences";
     - a removed runtime ends the comparison with a notice.
   - **Table:**
     - 1 to 100 rows (the preview cap), with "n more rows not shown";
     - 1 to about 30 columns, from the union of keys in first-seen order;
     - missing cells are empty;
     - a cell holding a nested object prints its one-line preview.
   - **JSON:** up to the 10,000-character string preview; text that does not parse is not offered as JSON.
   - **Response:** the reading, text, cut, not-read and empty-body states, and 0 to about 40 headers.
   - **Console groups:** nested to any depth, with the indent capped at 8 levels; a `groupEnd` without a group is ignored.
6. **Interaction and layout.**
   - **Compare bar:** 24px, the raised ground, hairline below. The runtime heads align with the result columns, and the Stop button is a quiet text button.
   - **Narrow windows:** at 720px the results column may hold three columns of about 100px; values cut with an ellipsis, in full in the title, the row's accessible name and the inspector.
   - **Viewer tabs:** a WAI-ARIA tablist with arrow keys, set like the panel tabs.
   - **Tables:** scroll inside the inspector body. In the console, a table is as wide as its columns and scrolls sideways itself.
   - **Group header:** a button with `aria-expanded`; Enter and Space toggle it.
   - **Motion:** only the chevron turns, as in the tree, and nothing under reduced motion.
7. **Constraints and open decisions.**
   - No new colours: the warning ground and ink already pass AA in both themes (M3 contrast test). Muted ink for agreeing lines is the existing muted token.
   - Every string goes in `strings.ts`.
   - Viewers must stay small enough to load with the inspector; a heavy one would use `React.lazy` (ADR 0024).
   - The browser preview replays the `compare` and `viewers` snippets recorded on all three runtimes.
   - A builder must not invent:
     - a second table style;
     - a JSON tree separate from the value tree;
     - icons beyond the existing chevron and ×;
     - runtime colours.

### Benchmark sheet (M4 SHOULD, ADR 0025)

Shaped and built by the orchestrator after the MUST surfaces.

1. **Job.** Answer "which of these is faster, and is the difference real?" without leaving the code.
2. **Entry.** Multiple selections (Mod-drag adds one), then "Benchmark selections" from the palette or the Run menu. The sheet starts at once, because the selections are the input. With fewer than two selections it says how to make them and runs nothing.
3. **Layout.** A wide sheet holding the one table style (`viewers/Table.module.css`) with four columns:
   - Selection: name, line range, and the first line of code in muted mono;
   - Ops/sec: compact, right-aligned, tabular figures, with the full number and sample count in the title;
   - Margin: ±%, muted;
   - Compared: "Fastest" in bold, "Within the margin of the fastest" in muted ink, or "2.78× slower".

   The outer columns align with the title. Under the table sit a status line (measuring, or the reason there are no results, in error ink) and the micro-benchmark caveat in small muted text.
4. **Honesty.** A tie is said when the margins overlap, never "slower". The caveat names the runtime, the warm-up, and the setup run.
5. **Actions.** Close, and Run again; Stop replaces Run again while measuring. Closing ends the benchmark and its runner.
6. **Constraints.** No new tokens, no new icons, no chart: two to a handful of numbers read better as a table than as bars.

### After the M4 critique and audit (2026-12-05)

The critique was dual-agent: T-016 (Assessment A, 28/40) and T-017 (Assessment B, three detector findings). Every P1 and P2 finding is fixed, and so are most minor points. These decisions change the plan above:

- **The inspector is where a comparison is read.** While a tab compares runtimes, the inspector lists every runtime's result for the line, in full, under its label-caps name. Differing results sit on the warning ground with a sentence saying so. The results column still cuts values to fit, as section 6 allowed. The code therefore keeps its 60% of the window; the earlier wider results split is gone. Column rules run the full height of the results.
- **Table heads follow the Constant Width Rule, not the packages panel.**
  - A table of the user's data shows its keys exactly as written, in muted mono.
  - Label capitals stay for heads that are Jolt's own words, such as the benchmark. That is a `labels` variant of the one table style, not a second style.
  - Table cells are on the code size, matching the console lines around a `console.table`.
- **The viewer choice sits on the LINE row** in the small sans, quieter than the panel tabs. It controls a named tab panel.
- **The value-history scrubber** is a hairline with an ink cursor. Plum is kept for selection and focus.
- **Jolt's own words are in the sans:**
  - the response viewer's notes;
  - "Limited permissions";
  - the benchmark's verdicts and reasons.
- **The Deno switches sit under a "Deno permissions" sub-head** that carries what they share.
- **Focus and position:**
  - After a sheet opened from the palette closes, or after Stop comparing, focus returns to the code.
  - When the inspector opens over the inspected line, the editor scrolls that line back into view.
- **Kept as they are:**
  - "Stop comparing" and "Limited permissions" stay 20px tall inside their 24px bars. They meet WCAG 2.5.8 through its spacing exception, and the 24px Line Rule is about code lines.
  - A runtime that fails to start in a comparison is reported in the status line, as any failed run is; its column head's title names the runtime's path.
  - The inspected differing cell shows the plum selection rather than the warning ground; the inspector's sentence carries the difference.
- **Left for M5:** a gesture to add a benchmark selection by keyboard, as CodeMirror's default keymap offers none that is taught.

### After the M5 critique and audit (2026-12-05)

The M5 critique covered every surface in both themes. It was dual-agent: T-019 (Assessment A) and T-020 (Assessment B, the detector and the audit's evidence). It scored 29/40, up from 24, and listed 37 findings: 1 P1, 8 P2 and 28 P3. The audit scored 16/20. Every finding is fixed. Where the fix differs from the one proposed, the reason is given here. These decisions change the plan above:

- **Benchmark selections from the keyboard (F1).**
  - Run > Keep selection for benchmark (Cmd/Ctrl+Shift+B) keeps the current selection, marked in the selection plum.
  - The kept marks follow edits. They join the live selections when the benchmark sheet opens.
  - They stay marked while the table shows which selection is which, and are cleared when the sheet closes. The command with nothing selected forgets them, so a stray press can be taken back (T-021).
- **Muted means outdated (F2).** Console output beside its line is ink, like a value. Muted ink is left for rows from older code and for compare cells that agree.
- **The console opens on its newest entry (F3)** and stays there as entries arrive, unless it was scrolled up.
- **The editor and results keys are in the reference (F7, F5).** The shortcuts sheet and `docs/reference/shortcuts.md` carry an "Editor and results" table: leaving the editor, moving between results, the inspector tree, closing a tab, the mouse gesture and window zoom. On macOS it also notes Option+Tab and the Keyboard navigation setting.
- **The onboarding's Install button is solid ink on the ground (F6),** which is AA in both themes. Run's strip-ink fill is not on that screen, so the "one solid control" rule still holds per screen. Its lead now says code runs "with your own permissions" (brief section 4.4). The same sentence greets a first start in the status line.
- **Tabs past the strip's width (F8)** are counted at each end ("+3"). A click brings in the nearest hidden tab. The markers are mouse-only: the tab list is already reachable by arrow keys.
- **Settings marks the section in view (F9)** in its index: ink with a plum rule, and `aria-current`.
- **Run and the new-tab button go back to the code from Settings (F10, F30).** A new tab's editor takes focus.
- **A missing package is marked on its import (F11)** with an amber wavy underline under the specifier, whose title says where to install it. The install prompt stays in the console bar.
- **Tab into the editor says how to leave (F12).** When focus arrives by Tab, the status line reads "Tab indents. To leave the editor, press Escape, then Tab." until another key is pressed or focus leaves.
- **Escape in the bottom panel returns to the code (F13).** In the snippets delete question, the first Escape answers Keep (F14).
- **Sheets without their own Close or Cancel get a quiet Close at the top right (F15):** the palette's list, shortcuts and snippets. It is last in the DOM, so a sheet still opens on its first field.
- **The shortcuts sheet opens with focus on Close (F22),** not on the list. The list always scrolls, so it stays a tab stop, and no longer opens framed in plum.
- **Jolt's own words are in the sans (F20):** the console's stop notice and the onboarding's byte counter.
- **A file name in a sheet title keeps its case, in the mono (F21).**
- **The palette finds commands by other words (F23),** such as "prettier" for Format or "hotkeys" for the shortcuts.
- **When comparing, the inspector names the runtime its tree shows (F25).**
- **An empty editor says what to do (F26),** in muted ink.
- **Error rows show the message without the class name (F36),** so a narrow column keeps the useful end. The title, the accessible name, the inspector and the console keep the full text.
- **Smaller fixes:**
  - the packages field has a visible label, and Remove moves focus to the row that takes its place (F27, F4);
  - the sheet search's focus rule is 2px plum (F28);
  - the panel body is a tab stop only when it holds no control (F29);
  - the error underline starts at the first character, not under the indentation (F31);
  - the console uses the code size (F32);
  - the range error reads "Use a number from 10 to 28." (F33);
  - the runtime menu draws its own chevron, and the settings search hides the engine's clear button, so WebKit and Chromium match (F34);
  - one global placeholder rule in muted ink, AA in both themes (F37);
  - stack traces use the Lucide chevron (F16);
  - status items are centred (F17);
  - the gutter keeps a gap before scrolled code (F18);
  - the collapsed bar shows a run's latest entry even when it has no line (F19);
  - long compare heads end in an ellipsis (F24);
  - the onboarding lead is one sentence (F35).
- **The audit's page zoom (P2, WCAG 1.4.4).** Cmd/Ctrl with `=`, `-` and `0` zoom the whole window, through Tauri's `zoomHotkeysEnabled`. It needs one permission, `core:webview:allow-set-webview-zoom` (`docs/architecture/security.md`).
- **Detector findings kept as they are:**
  - the console's depth guides (a repeating gradient is how the 1px guides are drawn, not decoration);
  - the 12px panel gutter (text at the window edge in a full-bleed tool pane);
  - colours in test data.
- **Final screenshots** are in `docs/screenshots/`: both themes, three window sizes for the workspace, and each surface at 1280×800. `pnpm screenshots` in apps/desktop recaptures them from the recorded runs.
