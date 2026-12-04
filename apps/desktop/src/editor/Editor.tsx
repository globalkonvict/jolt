// Editor.tsx: the code editor for one tab.
//
// Why it exists: wraps a CodeMirror view in React. It reports edits to the
// controller (with where each line went), shows logpoints and error lines,
// and tells the results column when line positions change so results stay
// on their lines.
// Talks to: `extensions.ts`, `lines.ts`, the controller, and the results
// column through `onView` and `onGeometry`.

import { Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import type { Tab } from '../state/controller';
import { useController } from '../state/context';
import { editorExtensions, setErrorLines, setLogpoints } from './extensions';
import { lineMapper } from './lines';
import styles from './Editor.module.css';

/** Props for {@link Editor}. */
export interface EditorProps {
  /** The tab whose code this editor shows. Remount the editor (key it) to switch tabs. */
  tab: Tab;
  /** Lines to mark as errors. */
  errorLines: number[];
  /** Receives the CodeMirror view once it exists, and null when it goes. */
  onView(view: EditorView | null): void;
  /** Called whenever line positions may have changed (edits, scrolling, resizing). */
  onGeometry(): void;
}

/** The code editor for one tab. */
export function Editor({ tab, errorLines, onView, onGeometry }: EditorProps) {
  const controller = useController();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Callbacks read through a ref so the view is created once per tab.
  const latest = useRef({ onGeometry, tabId: tab.id });
  latest.current = { onGeometry, tabId: tab.id };

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view is created once per mounted tab; later props reach it through effects.
  useEffect(() => {
    const created = new EditorView({
      parent: host.current as HTMLDivElement,
      doc: tab.code,
      extensions: [
        Prec.highest(
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                controller.run(latest.current.tabId);
                return true;
              },
            },
            {
              key: 'F9',
              run: (v) => {
                const line = v.state.doc.lineAt(v.state.selection.main.head).number;
                controller.toggleLogpoint(latest.current.tabId, line);
                return true;
              },
            },
          ]),
        ),
        editorExtensions(tab.filename, (line) =>
          controller.toggleLogpoint(latest.current.tabId, line),
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const id = latest.current.tabId;
            controller.remapLines(
              id,
              lineMapper(update.startState.doc, update.state.doc, update.changes),
            );
            controller.edit(id, update.state.doc.toString());
          }
          if (
            update.docChanged ||
            update.geometryChanged ||
            update.viewportChanged ||
            update.heightChanged
          ) {
            latest.current.onGeometry();
          }
        }),
      ],
    });
    const onScroll = () => latest.current.onGeometry();
    created.scrollDOM.addEventListener('scroll', onScroll, { passive: true });
    view.current = created;
    onView(created);
    created.focus();
    return () => {
      created.scrollDOM.removeEventListener('scroll', onScroll);
      created.destroy();
      view.current = null;
      onView(null);
    };
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: setLogpoints.of(tab.logpoints) });
  }, [tab.logpoints]);

  useEffect(() => {
    view.current?.dispatch({ effects: setErrorLines.of(errorLines) });
  }, [errorLines]);

  return <div ref={host} className={styles.editor} />;
}
