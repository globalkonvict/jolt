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
