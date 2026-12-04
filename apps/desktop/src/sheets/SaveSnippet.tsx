// SaveSnippet.tsx: saves the current tab as a snippet file.
//
// Why it exists: the other half of the snippets sheet. The name starts as the
// tab's name; saving over a snippet of the same name is said before it happens.
// Talks to: the controller (`ipc.saveSnippet`).

import { useEffect, useState } from 'react';
import type { CommandContext } from '../commands/registry';
import { strings } from '../strings';
import { Sheet } from './Sheet';
import sheet from './Sheet.module.css';
import { snippetsFolder } from './snippetsFolder';

/** The save-as-snippet sheet. */
export function SaveSnippet({ context }: { context: CommandContext }) {
  const { controller, tab } = context;
  const [name, setName] = useState(tab.filename);
  const [folder, setFolder] = useState<string | null>(null);
  const [taken, setTaken] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void snippetsFolder(controller).then(async (where) => {
      setFolder(where);
      const list = await controller.ipc.snippets(where).catch(() => []);
      setTaken(list.map((s) => s.name));
    });
  }, [controller]);

  const save = async () => {
    if (folder === null) return;
    try {
      await controller.ipc.saveSnippet(folder, name.trim(), tab.code);
      controller.openSheet(null);
      controller.app.update((s) => ({ ...s, notice: strings.snippets.saved(name.trim()) }));
    } catch (failure) {
      setError(String(failure));
    }
  };

  return (
    <Sheet title={strings.commands['snippet.save']}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label className={sheet.field}>
          <span className={sheet.label}>{strings.snippets.name}</span>
          <input
            className={sheet.input}
            // biome-ignore lint/a11y/noAutofocus: the sheet opens to name the snippet.
            autoFocus
            spellCheck={false}
            value={name}
            aria-invalid={error !== null}
            aria-describedby="snippet-name-note"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <span id="snippet-name-note" className={error ? sheet.error : sheet.muted}>
            {error ??
              (taken.includes(name.trim()) ? strings.snippets.replaces : strings.snippets.nameHint)}
          </span>
        </label>
        <div className={sheet.actions}>
          <span className={sheet.spacer} />
          <button type="button" className={sheet.button} onClick={() => controller.openSheet(null)}>
            {strings.sheet.cancel}
          </button>
          <button
            type="submit"
            className={`${sheet.button} ${sheet.primary}`}
            disabled={folder === null}
          >
            {strings.snippets.save}
          </button>
        </div>
      </form>
      {folder && (
        <p className={sheet.footnote}>
          {strings.snippets.folder} <span className={sheet.path}>{folder}</span>
        </p>
      )}
    </Sheet>
  );
}
