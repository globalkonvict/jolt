---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0006: Build UI primitives from native HTML elements and WAI-ARIA patterns

## Context and Problem Statement

The app needs a command palette, menus, tooltips, a tabs strip, dialogs, a value tree and a settings form. These must be fully keyboard operable with screen-reader labels (BUILD_BRIEF section 8) and must work in WebKit (macOS, Linux) and Chromium-based WebView2 (Windows). Section 4.1 leaves component primitives to us.

## Decision Drivers

- Accessibility must be correct, not approximate.
- Bundle size and dependency count.
- The design must not look like an admin template (Appendix C).

## Considered Options

- Native elements (`<dialog>`, `<button>`, `<details>`, `<input>`) plus small hand-written components that follow the WAI-ARIA Authoring Practices
- Radix UI primitives
- React Aria Components
- A styled kit such as shadcn/ui or MUI

## Decision Outcome

Chosen option: "Native elements plus hand-written components following the WAI-ARIA Authoring Practices", because the platform already supplies focus trapping and Escape handling in `<dialog>`, and the remaining widgets (listbox for the palette, tree for the inspector, tablist) are each one small component with a documented keyboard pattern.

- Use `<dialog>` for modal surfaces. Do not depend on the Popover API until the support matrix confirms every target webview has it.
- Each hand-written widget links to its APG pattern in its file header and has a Testing Library test for its keyboard behaviour; Playwright runs axe checks on the main flows.

### Consequences

- Good, because there are no dependencies and full control over look and density.
- Bad, because we own the keyboard logic. If a widget's tests show we cannot get it right, adopt the matching React Aria hook for that widget only and record it in a new ADR.

### Confirmation

Automated accessibility checks in Playwright (milestone M2 onward) and keyboard tests for every widget.

## Pros and Cons of the Options

### Radix UI

- Good, because the primitives are solid and unstyled.
- Bad, because each primitive is a dependency, and its portal and positioning layers add weight.

### React Aria Components

- Good, because it has the best accessibility coverage.
- Bad, because it is large and its abstractions are unfamiliar to newcomers.

### shadcn/ui or MUI

- Bad, because they bring a visual language (and with shadcn, Tailwind) that conflicts with the design brief.
