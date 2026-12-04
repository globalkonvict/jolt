---
name: Jolt
description: A desktop JavaScript and TypeScript scratchpad where each line's result is typeset beside it.
---

<!-- SEED: established with the user before implementation; re-run /impeccable document once there's code to capture the actual tokens and components. -->

# Design System: Jolt

Seed written in milestone M0 with Impeccable's `document` seed mode, from a direction roll (degraded: no catalog challengers, because Impeccable telemetry is off). The owner's brief answered the discovery questions (BUILD_BRIEF Appendix C). It commits the visual world and its invariants; it does not pretend implementation tokens exist. The first build (main window, M2) resolves values, and `/impeccable document` then refreshes this file and writes `.impeccable/design.json`. The first surface's direction contract lives in `apps/desktop/.impeccable/surfaces/src-app-tsx.md`.

## Overview

**Thesis.** Results are typeset as margin notes on a technical listing. The world is the printed technical report of the troff era: dense, exact, set on a strict baseline grid, printed in black ink plus one spot colour. In an Operate surface, the world lends only four things: type, palette, density and one signature move. Layout, navigation and controls stay the standard ones a developer already knows.

**Signature move: margin change bars.** troff's margin character marked changed lines with a bar in the margin. In Jolt, a thin spot-ink bar in the gutter between code and results marks every line whose reported value changed in the latest run. It is functional, it is the only ornament, and it never shifts layout.

**Material character.** Paper and ink, not glass and light. Flat surfaces separated by hairline rules and by tone, never by drop shadows or blur.

**Motion grammar.** Results appear instantly; no fade or slide on arrival. Change bars may appear with a brief opacity step (under 120 ms), removed entirely under reduced motion. No decorative animation.

**Imagery.** None in the app. The product's own screens are the only imagery anywhere, including the website.

**The Shared Baseline Rule.** Every result sits on the exact baseline of the line that produced it. Type size, line height and padding exist to keep that true; nothing may break it.

## Colors

Strategy: restrained with a committed spot ink. Tinted grounds (never neutral grey, never cream), true ink for text, one plum spot ink for the shell and the signature move, and red and amber only where they carry meaning. Dark and light are designed together as equals; the app follows the system setting by default.

### Primary

- **Plum spot ink** `[to be resolved during implementation]`: the colour of a report cover. Carries the top strip, selection, focus rings and the margin change bars. Never used for body text or for errors.

### Neutral

- **Report paper** (light ground) `[to be resolved during implementation]`: a cool, faintly tinted white. Not cream.
- **Ink night** (dark ground) `[to be resolved during implementation]`: a deep ink-black with a slight cool tint. Not neutral grey.
- **Ink** (text) and **muted ink** (secondary text, line numbers) `[to be resolved during implementation]`, one pair per theme.
- **Rule** (hairlines between panes and rows) `[to be resolved during implementation]`.

### State

- **Error red** and **warning amber** `[to be resolved during implementation]`: only for errors, warnings and failed runs. Never decorative.

### Named Rules

**The One Ink Rule.** Plum is the only hue in the chrome. If a second hue appears, it must be an error or a warning.

**The AA Both Ways Rule.** Every text and focus colour pair meets WCAG 2.2 AA in both themes, measured, before it ships.

## Typography

- **Code and values:** Atkinson Hyperlegible Mono, constant width. Chosen because values must be unambiguous: its 0/O, 1/l/I and quote forms are distinct by design.
- **Interface text:** Atkinson Hyperlegible Next, from the same family, so chrome and code read as one system.
- Both are bundled and subset; licence expected to be SIL OFL 1.1, to be confirmed from the font files' own licence when bundling in M2.
- Exact sizes, weights and the editor line height: `[to be resolved during implementation]`.

### Hierarchy

- Panel labels are set like manual section heads: bold, capitals, slightly tracked, small.
- Figures are tabular everywhere (timings, counts, line numbers, sizes), so columns of numbers align.

### Named Rules

**The Constant Width Rule.** Anything the user's code produced is set in the mono. Anything Jolt says about it is set in the sans.

## Layout

Dense but legible: generous line height in the editor, tight chrome everywhere else. Editor and results share one baseline grid and one vertical scroll. Panels (console, inspector) collapse; nothing is modal unless it must be. Exact measurements are resolved in M2.

## Elevation & Depth

Flat. Depth comes from tone (a slightly different ground for panels) and hairline rules. No drop shadows on panels, no blur, no glass. The command palette is the one floating surface, separated by a rule and a ground change rather than a large shadow.

## Shapes

Square-shouldered: small corner radii on controls only (in the range of a couple of pixels), square panes and rules. No pills, no large rounded cards.

## Do's and Don'ts

### Do

- Keep every result on its line's baseline.
- Use the plum ink for the change bars, selection and focus, and nowhere decorative.
- Set every number in tabular figures.
- Design each colour pair for both themes at once.

### Don't

- No gradients, glows, glass or blur.
- No oversized rounded cards, pills or emoji used as icons.
- No marketing illustration, in the app or on the website.
- No terminal or IDE costume (prompt glyphs, function-key bars, editor-clone chrome), and nothing that imitates another playground's look.
- No settings screen that looks like an admin-template form.
