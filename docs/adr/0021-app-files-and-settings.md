---
status: accepted
date: 2026-12-04
decision-makers: orchestrator
---

# 0021: The app's files: JSON on disk, the settings schema in TypeScript

## Context and Problem Statement

M3 adds state that must outlive the app:

- tabs and the session (restored on restart);
- settings, in a human-readable file with a documented schema (section 3.2);
- environment variables, stored locally and never logged;
- user themes (a folder of JSON files);
- snippets (plain files in a folder the user can see and version with git).

Section 7 asks that one schema entry generates a setting's storage, default and settings-page row. Where do these live, in what format, and who owns the schema?

## Decision Drivers

- Human-readable and hand-editable, with a documented schema.
- No data loss: a crash during a write must not leave a half-written file.
- Smallest correct solution: the Rust side should not grow a second copy of the schema.
- Secrets (environment values) are never logged and are readable only by the user.

## Considered Options

- JSON files in the app data folder. The schema lives in TypeScript; Rust only reads and writes whole files.
- TOML settings with a Rust schema, exported to TypeScript.
- The webview's `localStorage`.

## Decision Outcome

Chosen option: JSON files in the app data folder, with the schema in TypeScript.

- **Files.** These live in `<app data>` (Tauri's app data folder for the product identifier):
  - `settings.json`: only the values that differ from their defaults, keyed by setting id, such as `"editor.fontSize": 15`;
  - `session.json`: tabs, the active tab, and each tab's code, runtime, logpoints, folder and environment;
  - `env.json`: global environment variables, written as `.env` lines (`NAME=value`) despite the file name (Amended 2026-12-05 after the M6 consistency read: the ADR said only "global environment variables"; see `apps/desktop/src/state/persist.ts`);
  - `session.unreadable.json`: a `session.json` that could not be fully restored, copied once at start before autosave replaces it (added after the M3 review, so a typo in a hand edit never loses tabs);
  - `themes/*.json`: user themes.
- **Writes are atomic.** A file is written to a temporary name in the same folder, flushed, then renamed over the old one. `env.json`, `session.json` and `session.unreadable.json`, which can hold environment values, are created readable by the user only (mode 0600 on macOS and Linux).
- **Rust stays schema-free.** Two commands do all the work:
  - `load_file(name)` returns the text or nothing;
  - `save_file(name, text)` writes atomically.

  Both accept only the fixed names above, so the webview cannot reach any other path.
- **The schema is a TypeScript registry.** `apps/desktop/src/settings/registry.ts` has one entry per setting: id, section, label, type, default and options. That one entry gives:
  - the default;
  - validation on load (unknown keys are kept, invalid values fall back to the default with a notice);
  - the settings-page row;
  - the generated reference page (`docs/reference/settings.md`).
- **Environment values.** They live in `env.json` and in session tabs. The Rust type that carries them prints `<hidden>` in debug output, so a value can never reach a log or error message.
- **Snippets.** Plain `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs` and `.mts` files in a folder the user can see (Amended 2026-12-05 after the M6 consistency read: the extension list in `crates/jolt-core/src/snippets.rs`):
  - default `~/Documents/<product> Snippets` (from `product.json`), changeable in settings;
  - listing, search, insert, import (copy a file in) and export (save a copy elsewhere) work on that folder.
- **`localStorage`.** Used only by the browser preview, as a stand-in for the files.

### Consequences

- Good, because the files are readable, diffable and documented from one source.
- Good, because the Rust surface is two small commands.
- Bad, because the schema is not checked on the Rust side. Rust never reads settings, so nothing there depends on it.

### Confirmation

Rust tests cover the atomic write, the 0600 mode and the name allowlist. Vitest covers registry validation (defaults, invalid values, unknown keys). A test checks that the settings reference page is generated from the registry.
