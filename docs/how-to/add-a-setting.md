# How to add a setting

A setting is one entry in a registry. That entry gives the stored value, its default, the check on load and the row in Settings. This guide adds a true-or-false setting called `editor.showWhitespace`. Use your own name.

## Steps

1. Open `apps/desktop/src/settings/registry.ts`. Add one line to `SETTINGS`, next to the others in the same section:

   ```ts
   'editor.showWhitespace': { section: 'editor', kind: 'boolean', default: false },
   ```

   `section` is one of `SECTIONS` in the same file. `kind` is `boolean`, `number` (needs `min` and `max`), `choice` (needs `options`) or `text`. The key becomes the name in the user's `settings.json`.

2. Open `apps/desktop/src/strings.ts`. Find `items` inside `settings`, and add the label. `help` is optional:

   ```ts
   'editor.showWhitespace': { label: 'Show whitespace', help: 'Mark spaces and tabs.' },
   ```

   Until you do this, `pnpm typecheck` fails: the type of `items` requires one entry per setting. A `choice` setting also needs a label for each option in `strings.settings.options`.

3. Regenerate the settings reference. A test fails until you do:

   ```sh
   cd apps/desktop
   pnpm reference
   ```

   This rewrites `docs/reference/settings.md`. Never edit that file by hand. `pnpm verify` runs the same test, so a stale reference fails there too.

4. Read the value where it is used. Code that holds the settings store reads it like this (from `apps/desktop/src/commands/registry.ts`):

   ```ts
   controller.settings.get()['format.onSave']
   ```

   Editor settings are wired in `apps/desktop/src/editor/settings.ts`. See how `editor.wordWrap` is picked in `editorSettingsOf`, typed in `EditorSettings`, and turned into `EditorView.lineWrapping` in `settingsExtensions`. A new editor setting needs the same three edits there.

   If the setting switches something the editor already does all the time, such as `highlightActiveLine()`, move that extension: delete it from the list in `apps/desktop/src/editor/extensions.ts` and return it from `settingsExtensions` only when the setting is on. Otherwise it stays on whatever the setting says.

5. Run the checks from the repository root:

   ```sh
   pnpm verify
   ```

   When it works, the last line is `VERIFY: PASS`.

## If it fails

- `docs/reference/settings.md` test fails: you skipped step 3. Run `pnpm reference` in `apps/desktop` and check the diff.
- A type error about `items`: step 2 is missing or the key is spelled differently from step 1.
- A saved value that is not valid (wrong type, out of range, not in `options`) is replaced by the default on load. This is expected.
- Every check writes its log to `target/verify/<check>.log`.

## Tests

You do not need a new test for a simple setting. The existing tests cover the registry, the settings page and the reference file. Add a test where you read the value if the behaviour is new. For an editor setting, test `settingsExtensions` directly: it returns an empty list when the setting is off.

`pnpm format` may rewrap lines you touched (it needs `cargo` on your `PATH`; run `. "$HOME/.cargo/env"` if it is not found). That is only layout.
