// Editor.tsx: the code editor for one tab.
//
// Why it exists: wraps a CodeMirror view in React. It reports edits to the
// controller (with where each line went), shows logpoints, error lines and
// the imports of missing packages, and tells the results column when line
// positions change so results stay on their lines. When focus arrives by Tab, the status line says how to leave.
// Talks to: `extensions.ts`, `lines.ts`, the controller, and the results
// column through `onView` and `onGeometry`.

import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './Editor.module.css';
import { editorExtensions, setErrorLines, setLogpoints } from './extensions';
import { lineMapper } from './lines';
import { setMissing } from './missing';
import { editorSettings, editorSettingsOf, vimCompartment } from './settings';

/** When a plain Tab was the latest key, so focus arriving by Tab can be told from a click. */
let lastTabAt = Number.NEGATIVE_INFINITY;
/** Focus this soon after a Tab press came from it. */
const TAB_FOCUS_MS = 300;
const NONE: readonly string[] = [];
/** Keys that are part of the way out (Escape, then Tab), so the hint stays for them. */
const LEAVING_KEYS = new Set(['Tab', 'Shift', 'Escape']);
window.addEventListener(
  'keydown',
  (event) => {
    // Only a plain Tab, and only as the latest key: after Ctrl+Tab (switch tabs) or Cmd+T
    // (new tab), the new editor takes focus without being tabbed into.
    const plainTab = event.key === 'Tab' && !event.ctrlKey && !event.metaKey;
    lastTabAt = plainTab ? performance.now() : Number.NEGATIVE_INFINITY;
  },
  true,
);

/** Props for {@link Editor}. */
export interface EditorProps {
  /** The tab whose code this editor shows. Remount the editor (key it) to switch tabs. */
  tab: Tab;
  /** Lines to mark as errors. */
  errorLines: number[];
  /** Receives the CodeMirror view once it exists, and null when it goes. */
  onView(view: EditorView | null): void;
  /** Called whenever line positions may have changed (edits, resizing, other lines rendered). */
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
  const setHint = (hint: string | null) => {
    if (controller.app.get().hint !== hint) controller.app.update((s) => ({ ...s, hint }));
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: the view is created once per mounted tab; later props reach it through effects.
  useEffect(() => {
    const created = new EditorView({
      parent: host.current as HTMLDivElement,
      doc: tab.code,
      extensions: [
        // First, so a Vim keymap comes before the others; filled in below.
        vimCompartment.of([]),
        editorExtensions(tab.filename, (line) =>
          controller.toggleLogpoint(latest.current.tabId, line),
        ),
        // Tab indents here, which catches someone tabbing through the window. When focus
        // arrives by Tab, the status line says how to move on, until another key or leaving.
        // Observers, not handlers: they also see the keys the keymap handles, such as arrows.
        EditorView.domEventObservers({
          focus: () => {
            if (performance.now() - lastTabAt < TAB_FOCUS_MS) setHint(strings.editor.leaveHint);
          },
          blur: () => setHint(null),
          keydown: (event) => {
            if (!LEAVING_KEYS.has(event.key)) setHint(null);
          },
        }),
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
    // Scrolling needs no geometry tick: the results column follows the scroll with a
    // transform, and CodeMirror reports `viewportChanged` when it renders other lines.
    view.current = created;
    onView(created);
    // Take focus only when nothing else has it: moving through the tab list keeps focus there.
    const active = document.activeElement;
    if (!active || active === document.body || active.closest('.cm-editor')) created.focus();
    return () => {
      created.destroy();
      view.current = null;
      onView(null);
    };
  }, []);

  // Applies tab width, line numbers, wrapping and Vim now and when they change.
  useEffect(() => {
    let current = '';
    const apply = () => {
      const chosen = editorSettingsOf(controller.settings.get());
      const key = JSON.stringify(chosen);
      if (key === current) return;
      current = key;
      void editorSettings(chosen).then((effects) => {
        if (key === current) view.current?.dispatch({ effects });
      });
    };
    apply();
    return controller.settings.subscribe(apply);
  }, [controller]);

  useEffect(() => {
    view.current?.dispatch({ effects: setLogpoints.of(tab.logpoints) });
  }, [tab.logpoints]);

  useEffect(() => {
    view.current?.dispatch({ effects: setErrorLines.of(errorLines) });
  }, [errorLines]);

  const missing = useStore(controller.runs, (all) => all[tab.id]?.missing ?? NONE);
  useEffect(() => {
    view.current?.dispatch({ effects: setMissing.of(missing) });
  }, [missing]);

  return <div ref={host} className={styles.editor} />;
}
