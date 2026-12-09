// PackageSearch.tsx: the packages panel's add field, which suggests packages from npm.
//
// Why it exists: people rarely know a package's exact name. As they type, the
// last word is searched on the npm registry (ADR 0030) and the matches show in a
// list under the field (an ARIA combobox). Choosing one puts its name in the
// field; installing is still the Install button's job. A reply for an older word
// never shows, so suggestions are never stale (AGENTS.md).
// Talks to: `ipc.searchPackages` through the controller; `PackagesPanel` owns the value.

import type { PackageHit } from '@jolt/protocol/ipc';
import { useEffect, useRef, useState } from 'react';
import { useController } from '../state/context';
import { strings } from '../strings';
import styles from './Packages.module.css';

/** Wait this long after the last keystroke before searching. */
export const SEARCH_DEBOUNCE_MS = 300;
/** Shorter words match too much to be useful. */
const MIN_CHARS = 2;
const LIST_ID = 'packages-suggestions';

/** The word being typed: the last name in the field, without an `@version`. */
export function searchWord(value: string): string {
  const last = /[^\s,]*$/.exec(value)?.[0] ?? '';
  return last.replace(/(.)@.*$/, '$1');
}

/** Props for {@link PackageSearch}. */
export interface PackageSearchProps {
  /** The input's id, for its label and for "Show packages". */
  id: string;
  /** The field's text: package names separated by spaces or commas. */
  value: string;
  /** Called with the new text, typed or chosen. */
  onChange(value: string): void;
}

/** The add field with its suggestions. */
export function PackageSearch({ id, value, onChange }: PackageSearchProps) {
  const controller = useController();
  const [hits, setHits] = useState<PackageHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState('');
  // Each new word gets a number; a reply carrying an older one is dropped.
  const asked = useRef(0);
  // The name just chosen, so choosing it does not search for it again.
  const chosen = useRef<string | null>(null);
  const word = searchWord(value);

  useEffect(() => {
    const ask = ++asked.current;
    setHits([]);
    setActive(-1);
    setStatus('');
    if (word.length < MIN_CHARS || word === chosen.current) return;
    const timer = setTimeout(() => {
      setStatus(strings.packages.searching);
      controller.ipc.searchPackages(word).then(
        (found) => {
          if (ask !== asked.current) return;
          setHits(found);
          setStatus(found.length === 0 ? strings.packages.noneFound : '');
        },
        (error: unknown) => {
          if (ask !== asked.current) return;
          setStatus(error instanceof Error ? error.message : String(error));
        },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [word, controller]);

  const expanded = open && hits.length > 0;
  const choose = (hit: PackageHit) => {
    chosen.current = hit.name;
    onChange(value.replace(/[^\s,]*$/, hit.name));
    setOpen(false);
  };

  return (
    <div className={styles.search}>
      <input
        id={id}
        className={styles.input}
        role="combobox"
        aria-expanded={expanded}
        aria-controls={LIST_ID}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? `${LIST_ID}-${active}` : undefined}
        placeholder={strings.packages.addPlaceholder}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        value={value}
        onChange={(event) => {
          chosen.current = null;
          setOpen(true);
          onChange(event.target.value);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (hits.length === 0) return;
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            // Opening with Up starts from the last match, as a select does.
            const from = expanded ? active : step === 1 ? -1 : 0;
            setActive((from + step + hits.length) % hits.length);
            setOpen(true);
          } else if (event.key === 'Enter' && expanded && active >= 0) {
            event.preventDefault();
            choose(hits[active]);
          } else if (event.key === 'Escape' && expanded) {
            // Prevented, so the panel does not also send focus back to the code.
            event.preventDefault();
            setOpen(false);
          }
        }}
      />
      {/* Always in the page, so the listbox the field controls exists. */}
      <div
        id={LIST_ID}
        role="listbox"
        aria-label={strings.packages.suggestions}
        className={styles.options}
        hidden={!expanded}
      >
        {hits.map((hit, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: options are chosen from the combobox's keys (APG pattern).
          <div
            key={hit.name}
            id={`${LIST_ID}-${index}`}
            role="option"
            tabIndex={-1}
            aria-selected={index === active}
            className={styles.option}
            // Keeps focus in the field, so the keyboard carries on from there.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(hit)}
          >
            <span className={styles.optionName}>{hit.name}</span>
            <span className={styles.optionVersion}>{hit.version}</span>
            {hit.description && <span className={styles.optionDescription}>{hit.description}</span>}
          </div>
        ))}
      </div>
      {/* Always in the page (empty when quiet), so screen readers hear each change. */}
      <p className={styles.searchStatus} role="status">
        {open && !expanded ? status : ''}
      </p>
    </div>
  );
}
