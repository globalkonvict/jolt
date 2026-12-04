// App.tsx: the main window: top strip, editor beside results, bottom panel, status line.
//
// Why it exists: lays out the surfaces in the direction contract
// (apps/desktop/.impeccable/surfaces/src-app-tsx.md) and connects the editor's
// view to the results column and console, which need its line geometry.
// Talks to: the controller and every surface component.

import type { EditorView } from '@codemirror/view';
import { useCallback, useEffect, useMemo, useState } from 'react';
import styles from './App.module.css';
import { BottomPanel } from './chrome/BottomPanel';
import { StatusLine } from './chrome/StatusLine';
import { TopStrip } from './chrome/TopStrip';
import { Editor } from './editor/Editor';
import { ResultsColumn } from './results/ResultsColumn';
import { errorLines as errorLinesOf } from './results/rows';
import { useController } from './state/context';
import { useStore } from './state/store';

/** The main window. */
export function App() {
  const controller = useController();
  const tab = useStore(controller.app, (s) => s.tabs.find((t) => t.id === s.activeId));
  const run = useStore(controller.runs, (all) => (tab ? all[tab.id] : undefined));
  const [view, setView] = useState<EditorView | null>(null);
  const [geometry, setGeometry] = useState(0);
  const onGeometry = useCallback(() => setGeometry((n) => n + 1), []);
  const errorLines = useMemo(() => errorLinesOf(run), [run]);

  // Run and Stop work from anywhere in the window, not only inside the editor.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !tab || !(event.metaKey || event.ctrlKey)) return;
      if (event.key === 'Enter') controller.run(tab.id);
      else if (event.key === '.') controller.stop(tab.id);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller, tab]);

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
