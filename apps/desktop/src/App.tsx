// App.tsx: the main window: top strip, editor beside results, bottom panel, status line.
//
// Why it exists: lays out the surfaces in the direction contract
// (apps/desktop/.impeccable/surfaces/src-app-tsx.md) and connects the editor's
// view to the results column and console, which need its line geometry.
// Talks to: the controller and every surface component.

import { EditorView } from '@codemirror/view';
import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from './App.module.css';
import { BottomPanel } from './chrome/BottomPanel';
import { StatusLine } from './chrome/StatusLine';
import { TopStrip } from './chrome/TopStrip';
import { useCommands } from './commands/useCommands';
import { Editor } from './editor/Editor';
import { Onboarding } from './onboarding/Onboarding';
import { CompareBar } from './results/CompareBar';
import { ResultsColumn } from './results/ResultsColumn';
import { errorLines as errorLinesOf } from './results/rows';
import { useComparison } from './results/useComparison';
import { SettingsPage } from './settings/SettingsPage';
import { Sheets } from './sheets/Sheets';
import { useController } from './state/context';
import { useStore } from './state/store';
import type { Themes } from './theme/themes';

/** Props for {@link App}. */
export interface AppProps {
  /** The theme list, for the settings page and the theme picker. */
  themes: Themes;
}

/** The main window. */
export function App({ themes }: AppProps) {
  const controller = useController();
  const tab = useStore(controller.app, (s) => s.tabs.find((t) => t.id === s.activeId));
  const kind = useStore(controller.app, (s) => s.ipcKind);
  const screen = useStore(controller.app, (s) => s.screen);
  const sheet = useStore(controller.app, (s) => s.sheet);
  const selection = useStore(controller.app, (s) => s.selection);
  const run = useStore(controller.runs, (all) => (tab ? all[tab.id] : undefined));
  const [view, setView] = useState<EditorView | null>(null);
  const [geometry, setGeometry] = useState(0);
  const onGeometry = useCallback(() => setGeometry((n) => n + 1), []);
  const compared = useComparison(tab);
  const errorLines = useMemo(() => errorLinesOf(run), [run]);

  // No commands while onboarding: shortcuts and the menu would act on the hidden workspace.
  const context = useMemo(
    () => (tab && screen !== 'onboarding' ? { controller, tab, view } : null),
    [controller, tab, view, screen],
  );
  const runCommand = useCommands(context, kind === 'desktop');

  // Leaving settings, closing a sheet opened from the palette, or Stop comparing
  // removes the element that had focus; give the keyboard back to the code.
  const comparing = compared !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `comparing` is the trigger, not an input: Stop comparing removes the focused button.
  useEffect(() => {
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (screen === 'workspace' && sheet === null && lost) view?.focus();
  }, [screen, view, sheet, comparing]);

  // Opening the inspector can cover the inspected line on a short window; bring it back into view.
  useEffect(() => {
    if (!view || selection === null || selection.tab !== tab?.id) return;
    const line = view.state.doc.line(Math.min(selection.line, view.state.doc.lines));
    view.dispatch({ effects: EditorView.scrollIntoView(line.from, { y: 'nearest' }) });
  }, [view, selection, tab?.id]);

  if (!tab) return null;
  if (screen === 'onboarding') return <Onboarding />;
  return (
    <div className={styles.window}>
      <TopStrip tab={tab} />
      {screen === 'settings' && <SettingsPage themes={themes} />}
      {/* Hidden, not removed, under settings: the editor keeps its undo history. */}
      <div className={styles.code} hidden={screen !== 'workspace'}>
        <main className={styles.workspace} data-columns={compared?.runtimes.length}>
          {compared && <CompareBar tab={tab} compared={compared} />}
          <Editor
            // A new name can switch between TypeScript and JavaScript, so the editor starts again.
            key={`${tab.id}\n${tab.filename}`}
            tab={tab}
            errorLines={errorLines}
            onView={setView}
            onGeometry={onGeometry}
          />
          <ResultsColumn tab={tab} view={view} geometry={geometry} compared={compared} />
        </main>
        <BottomPanel tab={tab} view={view} />
      </div>
      <StatusLine tab={tab} />
      {context && (
        <Sheets context={context} onRun={(id) => runCommand(id, 'palette')} themes={themes} />
      )}
    </div>
  );
}
