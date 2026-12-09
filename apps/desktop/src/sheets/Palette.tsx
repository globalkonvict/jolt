// Palette.tsx: the command palette: type a command's name or its shortcut,
// Up and Down, Enter runs.
//
// Why it exists: BUILD_BRIEF section 3.1 asks that every action be reachable
// by keyboard. The palette lists every enabled command from the registry, with
// its menu and every shortcut it has, so it also answers "what is the key
// for…" and "what does ⌘K do".
// Talks to: the command registry, `Combobox`, `Sheet`.

import { useMemo } from 'react';
import {
  COMMAND_IDS,
  COMMANDS,
  type CommandContext,
  type CommandId,
  isEnabled,
} from '../commands/registry';
import { keysOf } from '../commands/useCommands';
import { strings } from '../strings';
import { Combobox } from './Combobox';
import { Sheet } from './Sheet';

/** Props for {@link Palette}. */
export interface PaletteProps {
  /** The window, tab and editor, to know which commands can run. */
  context: CommandContext;
  /** Runs a command after the palette has closed. */
  onRun(id: CommandId): void;
}

/** The command palette. */
export function Palette({ context, onRun }: PaletteProps) {
  const rows = useMemo(
    () =>
      COMMAND_IDS.filter((id) => isEnabled(id, context)).map((id) => ({
        id,
        title: strings.commands[id],
        detail: strings.menus[COMMANDS[id].menu],
        keywords: strings.commandKeywords[id],
        shortcuts: keysOf(id),
      })),
    [context],
  );

  const run = (id: CommandId) => {
    context.controller.openSheet(null);
    // Listed so its shortcuts can be found; picking it here closes it rather than doing nothing.
    if (id !== 'view.palette') onRun(id);
  };

  return (
    <Sheet title={strings.palette.title} hideTitle>
      <Combobox
        label={strings.palette.title}
        placeholder={strings.palette.placeholder}
        none={strings.palette.none}
        rows={rows}
        onPick={run}
      />
    </Sheet>
  );
}
