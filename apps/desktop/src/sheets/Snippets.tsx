// Snippets.tsx: find a snippet, preview it, open or insert it; import, export, delete.
//
// Why it exists: BUILD_BRIEF section 3.2: snippets are plain files in a folder
// people can see and version with git. The list narrows as you type (the same
// combobox pattern as the palette) and shows the chosen snippet beside it.
// Talks to: the controller (`ipc` snippet commands, new tabs), the editor view.

import type { Snippet } from '@jolt/protocol/ipc';
import { useCallback, useEffect, useState } from 'react';
import type { CommandContext } from '../commands/registry';
import { strings } from '../strings';
import { matchesQuery } from './filter';
import { Sheet } from './Sheet';
import sheet from './Sheet.module.css';
import styles from './Snippets.module.css';
import { snippetsFolder } from './snippetsFolder';

/** The snippets sheet. */
export function Snippets({ context }: { context: CommandContext }) {
  const { controller, view } = context;
  const [folder, setFolder] = useState<string | null>(null);
  const [list, setList] = useState<Snippet[] | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const where = await snippetsFolder(controller);
      setFolder(where);
      setList(await controller.ipc.snippets(where));
    } catch (failure) {
      setError(String(failure));
      setList([]);
    }
  }, [controller]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = (list ?? []).filter((s) => matchesQuery(s.name, query));
  const current = shown[Math.min(active, shown.length - 1)];

  const act = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(String(failure));
    }
  };
  const open = (snippet: Snippet | undefined) => {
    if (snippet?.text == null) return;
    controller.openSheet(null);
    controller.newTab(snippet.text, snippet.name);
  };
  const insert = (snippet: Snippet | undefined) => {
    if (snippet?.text == null || !view) return;
    controller.openSheet(null);
    view.dispatch(view.state.replaceSelection(snippet.text));
    view.focus();
  };

  return (
    <Sheet
      title={strings.snippets.title}
      wide
      closeButton
      // The first Escape answers the delete question with Keep, as Settings' search steps back.
      onEscape={() => {
        if (confirming === null) return false;
        setConfirming(null);
        return true;
      }}
    >
      <input
        className={sheet.search}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length > 0 ? 'snippet-list' : undefined}
        aria-activedescendant={current ? `snippet-${shown.indexOf(current)}` : undefined}
        aria-label={strings.snippets.search}
        placeholder={strings.snippets.search}
        // biome-ignore lint/a11y/noAutofocus: the sheet opens to be searched.
        autoFocus
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (step !== undefined && shown.length > 0) {
            setActive((shown.indexOf(current) + step + shown.length) % shown.length);
          } else if (event.key === 'Enter') open(current);
          else return;
          event.preventDefault();
        }}
      />
      {/* With no snippets at all there is nothing to preview: the sentence gets the width. */}
      {list !== null && list.length === 0 ? (
        <p className={sheet.empty}>{strings.snippets.none}</p>
      ) : (
        <div className={styles.body}>
          {list !== null && shown.length === 0 ? (
            <p className={sheet.empty}>{strings.snippets.noMatch(query)}</p>
          ) : (
            <div
              id="snippet-list"
              role="listbox"
              aria-label={strings.snippets.title}
              className={sheet.list}
            >
              {/* Ids by position: a snippet name may contain a space, which an id may not. */}
              {shown.map((snippet, index) => (
                // biome-ignore lint/a11y/useKeyWithClickEvents: options are chosen from the combobox's keys (APG pattern).
                <div
                  key={snippet.name}
                  id={`snippet-${index}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={snippet === current}
                  className={`${sheet.row} ${styles.name}`}
                  onClick={() => setActive(index)}
                  onDoubleClick={() => open(snippet)}
                >
                  <span className={sheet.rowTitle}>{snippet.name}</span>
                </div>
              ))}
            </div>
          )}
          <section className={styles.preview} aria-label={strings.snippets.preview}>
            <pre className={styles.code}>
              {current ? (current.text ?? strings.snippets.tooLarge) : ''}
            </pre>
          </section>
        </div>
      )}
      {error && (
        <p className={`${sheet.footnote} ${sheet.error}`} role="alert">
          {error}
        </p>
      )}
      <div className={sheet.actions}>
        <button
          type="button"
          className={sheet.button}
          disabled={folder === null}
          onClick={() =>
            act(async () => {
              const name = folder && (await controller.ipc.importSnippet(folder));
              if (name) await load();
            })
          }
        >
          {strings.snippets.import}
        </button>
        {/* With no snippets, Import is the only thing to do. */}
        {list !== null && list.length > 0 && (
          <>
            <button
              type="button"
              className={sheet.button}
              disabled={!current || folder === null}
              onClick={() =>
                act(() => controller.ipc.exportSnippet(folder ?? '', current?.name ?? ''))
              }
            >
              {strings.snippets.export}
            </button>
            {/* Delete becomes Keep in place and the confirmation follows it: a double-click cannot delete. */}
            <button
              type="button"
              className={sheet.button}
              disabled={!current || folder === null}
              onClick={() => setConfirming(confirming === null && current ? current.name : null)}
            >
              {current && confirming === current.name
                ? strings.snippets.keep
                : strings.snippets.delete}
            </button>
            {current && folder !== null && confirming === current.name && (
              <button
                type="button"
                className={`${sheet.button} ${sheet.danger}`}
                onClick={() => {
                  setConfirming(null);
                  void act(async () => {
                    await controller.ipc.removeSnippet(folder, current.name);
                    await load();
                  });
                }}
              >
                {strings.snippets.confirmDelete(current.name)}
              </button>
            )}
            <span className={sheet.spacer} />
            <button
              type="button"
              className={sheet.button}
              disabled={current?.text == null || !view}
              onClick={() => insert(current)}
            >
              {strings.snippets.insert}
            </button>
            <button
              type="button"
              className={`${sheet.button} ${sheet.primary}`}
              disabled={current?.text == null}
              onClick={() => open(current)}
            >
              {strings.snippets.open}
            </button>
          </>
        )}
      </div>
      {folder && (
        <p className={sheet.footnote}>
          {strings.snippets.folder} <span className={sheet.path}>{folder}</span>
        </p>
      )}
    </Sheet>
  );
}
