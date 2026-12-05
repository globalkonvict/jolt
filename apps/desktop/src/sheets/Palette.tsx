// Palette.tsx: the command palette: type to narrow, Up and Down, Enter runs.
//
// Why it exists: BUILD_BRIEF section 3.1 asks that every action be reachable
// by keyboard. The palette lists every enabled command from the registry, with
// its menu and shortcut. It follows the WAI-ARIA combobox pattern with a
// listbox popup (https://www.w3.org/WAI/ARIA/apg/patterns/combobox/).
// Talks to: the command registry, `Sheet`.

import { useMemo, useState } from 'react';
import { label } from '../commands/keys';
import {
  COMMAND_IDS,
  COMMANDS,
  type CommandContext,
  type CommandId,
  isEnabled,
} from '../commands/registry';
import { keysOf } from '../commands/useCommands';
import { strings } from '../strings';
import { matchesQuery } from './filter';
import { Sheet } from './Sheet';
import styles from './Sheet.module.css';

/** Props for {@link Palette}. */
export interface PaletteProps {
  /** The window, tab and editor, to know which commands can run. */
  context: CommandContext;
  /** Runs a command after the palette has closed. */
  onRun(id: CommandId): void;
}

/** The command palette. */
export function Palette({ context, onRun }: PaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const enabled = useMemo(
    () => COMMAND_IDS.filter((id) => id !== 'view.palette' && isEnabled(id, context)),
    [context],
  );
  const shown = enabled.filter((id) =>
    matchesQuery(`${strings.commands[id]} ${strings.commandKeywords[id] ?? ''}`, query),
  );
  const current = Math.min(active, shown.length - 1);

  const run = (id: CommandId | undefined) => {
    if (!id) return;
    context.controller.openSheet(null);
    onRun(id);
  };

  return (
    <Sheet title={strings.palette.title} hideTitle>
      <input
        className={styles.search}
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={shown.length > 0 ? 'palette-list' : undefined}
        aria-activedescendant={shown.length > 0 ? `palette-${shown[current]}` : undefined}
        aria-label={strings.palette.title}
        placeholder={strings.palette.placeholder}
        // biome-ignore lint/a11y/noAutofocus: the palette exists to be typed into.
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
          } else if (event.key === 'Enter') run(shown[current]);
          else return;
          event.preventDefault();
        }}
      />
      {shown.length === 0 ? (
        <p className={styles.empty}>{strings.palette.none(query)}</p>
      ) : (
        <div
          id="palette-list"
          role="listbox"
          aria-label={strings.palette.title}
          className={styles.list}
        >
          {shown.map((id, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: options are chosen from the combobox's keys (APG pattern).
            <div
              key={id}
              id={`palette-${id}`}
              role="option"
              tabIndex={-1}
              aria-selected={index === current}
              className={styles.row}
              onMouseMove={() => index !== current && setActive(index)}
              onClick={() => run(id)}
            >
              <span className={styles.rowTitle}>{strings.commands[id]}</span>
              <span className={styles.muted}>{strings.menus[COMMANDS[id].menu]}</span>
              <span className={styles.keys}>{keysOf(id)[0] ? label(keysOf(id)[0]) : ''}</span>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
