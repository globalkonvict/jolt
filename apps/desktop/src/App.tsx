// App.tsx: the main window: top strip, editor beside results, bottom panel, status line.
//
// Why it exists: lays out the surfaces in the direction contract
// (apps/desktop/.impeccable/surfaces/src-app-tsx.md) and connects the editor's
// view to the results column and console, which need its line geometry.
// Talks to: the controller and every surface component.

import type { EditorView } from '@codemirror/view';
import { useCallback, useMemo, useState } from 'react';
import styles from './App.module.css';
import { BottomPanel } from './chrome/BottomPanel';
import { StatusLine } from './chrome/StatusLine';
import { TopStrip } from './chrome/TopStrip';
import { useCommands } from './commands/useCommands';
import { Editor } from './editor/Editor';
import { ResultsColumn } from './results/ResultsColumn';
import { errorLines as errorLinesOf } from './results/rows';
import { useController } from './state/context';
import { useStore } from './state/store';

/** The main window. */
export function App() {
  const controller = useController();
  const tab = useStore(controller.app, (s) => s.tabs.find((t) => t.id === s.activeId));
  const kind = useStore(controller.app, (s) => s.ipcKind);
  const run = useStore(controller.runs, (all) => (tab ? all[tab.id] : undefined));
  const [view, setView] = useState<EditorView | null>(null);
  const [geometry, setGeometry] = useState(0);
  const onGeometry = useCallback(() => setGeometry((n) => n + 1), []);
  const errorLines = useMemo(() => errorLinesOf(run), [run]);

  const context = useMemo(() => (tab ? { controller, tab, view } : null), [controller, tab, view]);
  useCommands(context, kind === 'desktop');

  if (!tab) return null;
  return (
    <div className={styles.window}>
      <TopStrip tab={tab} />
      <main className={styles.workspace}>
        <Editor
          key={tab.id}
          tab={tab}
          errorLines={errorLines}
          onView={setView}
          onGeometry={onGeometry}
        />
        <ResultsColumn tab={tab} view={view} geometry={geometry} />
      </main>
      <BottomPanel tab={tab} view={view} />
      <StatusLine tab={tab} />
    </div>
  );
}
