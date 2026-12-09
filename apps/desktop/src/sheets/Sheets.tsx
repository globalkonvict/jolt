// Sheets.tsx: shows the open sheet, if any.
//
// Why it exists: at most one sheet is open (`AppState.sheet`); this picks its
// body so App stays a layout.
// Talks to: the controller and each sheet.

import type { CommandContext, CommandId } from '../commands/registry';
import { useStore } from '../state/store';
import type { Themes } from '../theme/themes';
import { BenchmarkSheet } from './BenchmarkSheet';
import { CompareSheet } from './CompareSheet';
import { EnvSheet } from './EnvSheet';
import { Palette } from './Palette';
import { SaveSnippet } from './SaveSnippet';
import { Shortcuts } from './Shortcuts';
import { Snippets } from './Snippets';
import { ThemePicker } from './ThemePicker';

/** Props for {@link Sheets}. */
export interface SheetsProps {
  /** The window, active tab and editor. */
  context: CommandContext;
  /** Runs a command chosen in the palette. */
  onRun(id: CommandId): void;
  /** The theme list, for the theme picker. */
  themes: Themes;
}

/** The open sheet. */
export function Sheets({ context, onRun, themes }: SheetsProps) {
  const open = useStore(context.controller.app, (s) => s.sheet);
  switch (open) {
    case 'palette':
      return <Palette context={context} onRun={onRun} />;
    case 'themes':
      return <ThemePicker themes={themes} />;
    case 'shortcuts':
      return <Shortcuts />;
    case 'snippets':
      return <Snippets context={context} />;
    case 'saveSnippet':
      return <SaveSnippet context={context} />;
    case 'env':
      return <EnvSheet key={context.tab.id} tab={context.tab} />;
    case 'globalEnv':
      return <EnvSheet tab={null} />;
    case 'compare':
      return <CompareSheet key={context.tab.id} tab={context.tab} />;
    case 'benchmark':
      return <BenchmarkSheet key={context.tab.id} context={context} />;
    case null:
      return null;
  }
}
