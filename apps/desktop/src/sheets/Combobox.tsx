// Combobox.tsx: a search field over a list: type to narrow, Up and Down move,
// Enter picks.
//
// Why it exists: the command palette and the theme picker are the same
// WAI-ARIA combobox with a listbox popup
// (https://www.w3.org/WAI/ARIA/apg/patterns/combobox/), so they share one, and
// with it the same keys. Focus stays in the field; the active row is named by
// `aria-activedescendant`.
// Talks to: `filter.ts`, `commands/keys.ts`. Used by `Palette` and `ThemePicker`.

import { useEffect, useState } from 'react';
import { label } from '../commands/keys';
import { matchesQuery, matchesShortcut } from './filter';
import styles from './Sheet.module.css';

/** One row of a {@link Combobox}. */
export interface ComboboxRow<Id extends string> {
  /** What picking the row gives back. */
  id: Id;
  /** What the row says. */
  title: string;
  /** Muted text after the title, such as a command's menu. */
  detail?: string;
  /** More words the row is found by, besides its title. */
  keywords?: string;
  /** Shortcuts in CodeMirror's notation: shown at the right, and found by typing them. */
  shortcuts?: readonly string[];
}

/** Props for {@link Combobox}. */
export interface ComboboxProps<Id extends string> {
  /** The field's and the list's accessible name. */
  label: string;
  /** Placeholder in the empty field. */
  placeholder: string;
  /** What to say when nothing matches. */
  none(query: string): string;
  /** Every row, in order. */
  rows: readonly ComboboxRow<Id>[];
  /** The row active before anything is typed; the first when left out. */
  start?: number;
  /** Called with the row Enter or a click picks. */
  onPick(id: Id): void;
  /** Called whenever another row becomes active, to preview it. */
  onActive?(id: Id): void;
}

/** Whether `query` finds a row by its title, its keywords or one of its shortcuts. */
function matches(row: ComboboxRow<string>, query: string): boolean {
  return (
    matchesQuery(`${row.title} ${row.keywords ?? ''}`, query) ||
    (row.shortcuts ?? []).some((shortcut) => matchesShortcut(shortcut, query))
  );
}

/** A search field over a list of rows. */
export function Combobox<Id extends string>(props: ComboboxProps<Id>) {
  const { rows, onPick, onActive } = props;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(props.start ?? 0);
  const shown = rows.filter((row) => matches(row, query));
  const current = Math.min(active, shown.length - 1);
  const activeId = shown[current]?.id;

  useEffect(() => {
    if (activeId !== undefined) onActive?.(activeId);
  }, [activeId, onActive]);

  return (
    <>
      <input
        className={styles.search}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length > 0 ? 'palette-list' : undefined}
        aria-activedescendant={shown.length > 0 ? `palette-option-${current}` : undefined}
        aria-label={props.label}
        placeholder={props.placeholder}
        // biome-ignore lint/a11y/noAutofocus: the list exists to be typed into.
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
            setActive((current + step + shown.length) % shown.length);
          } else if (event.key === 'Enter' && activeId !== undefined) onPick(activeId);
          else return;
          event.preventDefault();
        }}
      />
      {shown.length === 0 ? (
        <p className={styles.empty}>{props.none(query)}</p>
      ) : (
        <div id="palette-list" role="listbox" aria-label={props.label} className={styles.list}>
          {shown.map((row, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: options are chosen from the combobox's keys (APG pattern).
            <div
              key={row.id}
              // By position, since a user theme's id is a file name that may hold spaces.
              id={`palette-option-${index}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === current}
              className={styles.row}
              onMouseMove={() => index !== current && setActive(index)}
              onClick={() => onPick(row.id)}
            >
              <span className={styles.rowTitle}>{row.title}</span>
              {row.detail && <span className={styles.muted}>{row.detail}</span>}
              <span className={styles.keys}>
                {(row.shortcuts ?? []).map((shortcut) => label(shortcut)).join('  ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
