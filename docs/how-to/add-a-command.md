# How to add a command

A command is one entry in a registry. That entry gives a command palette row, an optional keyboard shortcut and a native menu item (ADR 0023, `docs/adr/0023-commands-and-menus.md`). This guide adds `view.hello`. Use your own id.

## Steps

1. Open `apps/desktop/src/commands/registry.ts`. Add an entry to `DEFINITIONS`. Entries are in menu order, so put it with the others in its menu:

   ```ts
   'view.hello': {
     menu: 'view',
     keys: ['Mod-Shift-h'],
     run: ({ controller }) => controller.showPanel('console'),
   },
   ```

   - `menu` is one of `file`, `edit`, `run`, `view`, `help`.
   - `keys` is optional. Leave it out for a command with no shortcut.
   - `run` gets the `CommandContext`: `controller`, `tab` and `view` (the editor, or null).
   - `enabled` is optional. Add `enabled: (context) => ...` to grey the command out when it cannot run.

   The palette, the shortcut and the native menu are all built from this entry, so there is nothing else to wire.

   A command that acts on the editor uses `view`, which is null when no editor is on screen (on the onboarding screen, for example). Copy the guard from `code.format`, and give focus back to the editor when you are done:

   ```ts
   'edit.firstLine': {
     menu: 'edit',
     run: ({ view }) => {
       view?.dispatch({ selection: { anchor: 0 }, scrollIntoView: true });
       view?.focus();
     },
     enabled: (context) => workspace(context) && context.view !== null,
   },
   ```

2. Open `apps/desktop/src/strings.ts`. Add the title to `commands`, which the palette and menu show:

   ```ts
   'view.hello': 'Say hello',
   ```

   Until you do this, `pnpm typecheck` fails and the registry test fails. The quickest check is `pnpm exec vitest run src/commands` in `apps/desktop`.

3. Optional: add words the palette should also find the command by, in `COMMAND_KEYWORDS` in the same file:

   ```ts
   'view.hello': 'greeting demo',
   ```

4. Regenerate the shortcuts reference. A test checks it:

   ```sh
   cd apps/desktop
   pnpm reference
   ```

   This rewrites `docs/reference/shortcuts.md`. Never edit it by hand. The file lists only commands that have a shortcut, so for a command without `keys` nothing changes.

5. Run the checks from the repository root:

   ```sh
   pnpm verify
   ```

   When it works, the last line is `VERIFY: PASS`.

## How shortcut keys are written

Keys use CodeMirror's notation, read by `apps/desktop/src/commands/keys.ts`. Join modifiers and the key with `-`:

- `Mod` is Cmd on macOS and Ctrl elsewhere. Use it for most shortcuts.
- `Ctrl`, `Shift` and `Alt` are the other modifiers.
- The last part is the key: a letter in lower case (`h`), `Enter`, `Tab`, `F2`, `,` or `.`.
- Examples: `Mod-Shift-p`, `Mod-,`, `Ctrl-Tab`, `F9`.

## Avoid a clash

`pnpm verify` runs `registry.test.ts`, which fails if two commands share a shortcut (the check ignores letter case). To check first, search the registry for your keys:

```sh
grep -n "Mod-Shift-h" apps/desktop/src/commands/registry.ts
```

Also read `docs/reference/shortcuts.md`. It lists the keys in use, and `strings.keysInPlace` in `strings.ts` holds keys that belong to one part of the window. Avoid the editor's own keys, such as `Mod-z` and `Mod-f`.

## If it fails

- Registry test: "expected ... to be ..." on the shortcut count means a clash. Pick other keys.
- The same test fails on the reference file if you skipped step 4.
- A type error about `commands`: the title in step 2 is missing or misspelled.
- Every check writes its log to `target/verify/<check>.log`.
