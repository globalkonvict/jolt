---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0005: Style with plain CSS, CSS Modules and design tokens as custom properties

## Context and Problem Statement

BUILD_BRIEF section 8 requires design tokens as CSS custom properties, themes as token sets, and no hard-coded colours in components. Section 3.2 says a theme is one JSON file of tokens that users can drop into a folder. We must pick a styling approach for the React app and share tokens with the website.

## Decision Drivers

- Themes must switch at run time from a JSON file, with no rebuild.
- Bundle size: the initial frontend budget is 1.5 MB.
- Newcomer familiarity and no extra build plugins.

## Considered Options

- Plain CSS with CSS Modules (built into Vite) and a global token sheet
- Tailwind CSS
- CSS-in-JS (styled-components, Emotion)
- Vanilla Extract

## Decision Outcome

Chosen option: "Plain CSS with CSS Modules and a global token sheet", because Vite supports CSS Modules with no plugin, custom properties are the native mechanism for run-time theming, and every web developer can read plain CSS.

- A global sheet defines semantic custom properties for the default theme. (Amended 2026-12-05 after the M6 consistency read: it shipped as `apps/desktop/src/styles/global.css`, and the colour names became `--color-ground`, `--color-ink-muted` and the others in [docs/reference/theme-tokens.md](../reference/theme-tokens.md), not `tokens.css` and `--color-surface`.)
- A theme JSON file maps the same token names to values; loading a theme sets them on the root element. Components only ever use `var(--token)`.
- Each component has a `Component.module.css` next to it.
- The website imports the same token sheet, so both share one identity.

### Consequences

- Good, because zero runtime cost and zero dependencies.
- Good, because the "no hard-coded colours" rule can be checked with a grep in `pnpm verify`.
- Bad, because there are no utility classes; layout CSS is written by hand.

### Confirmation

A verify check (added with the frontend in M2) fails if a component stylesheet contains a colour literal instead of a token.

## Pros and Cons of the Options

### Tailwind CSS

- Good, because it is fast to write and popular.
- Bad, because it adds a build step and configuration, and run-time themes still need custom properties underneath.

### CSS-in-JS

- Bad, because it adds run-time cost and bundle weight, and its theme objects duplicate the token JSON.

### Vanilla Extract

- Bad, because it is a build plugin and an extra concept for newcomers.
