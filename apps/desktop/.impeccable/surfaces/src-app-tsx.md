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
