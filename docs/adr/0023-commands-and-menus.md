---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0023: One command registry gives the palette entry, the shortcut and the menu item

## Context and Problem Statement

BUILD_BRIEF section 3.1 asks for a command palette, every action reachable by keyboard, and a shortcuts reference. Section 7 makes "command" an extension point: one registration gives a palette entry, an optional shortcut and a menu item. Where do commands live, and how do they reach the native menu?

## Decision Drivers

- One registration per command; nothing to keep in step by hand.
- No new dependency; Tauri's own menu API is already available.
- Shortcuts must not fight the editor's own keys.

## Considered Options

- A TypeScript registry, with the native menu built from it through `@tauri-apps/api/menu`.
- Menus defined in Rust, with commands sent to the webview as events.
- A palette only, no native menu.

## Decision Outcome

Chosen option: a TypeScript registry, `apps/desktop/src/commands/registry.ts`. A command is:

- an id (`tab.new`), the key of its entry, and `menu`, the menu it sits under;
- optional `keys`, a list of shortcuts in CodeMirror's key notation (`Mod-t`);
- `run(context)`, and an optional `enabled(context)`.

The title lives in `strings.commands`, keyed by the id, so all text stays in one module. (Amended 2026-12-05 after the M6 consistency read: the first version named the fields `section`, `shortcut` and `title`; the shipped `Command` interface is as above.)

From the one list:

- the palette lists and searches every enabled command;
- a single keymap with the highest precedence runs shortcuts, inside the editor and out;
- the native menu bar is built once at start with `Menu.new` and `setAsAppMenu`, needing only Tauri's `core:menu:default` permission;
- the shortcuts reference (a dialog, and `docs/reference/shortcuts.md`) is generated.

The browser preview has no native menu, and everything else works the same.

### Consequences

- Good, because adding a command is one entry, which is what the section 7 guide teaches.
- Bad, because menu item labels come from the webview, so the menu appears once the frontend has loaded (a fraction of a second after the window).

### Confirmation

A Vitest test checks that ids and shortcuts are unique, and that every shortcut appears in the generated reference.
