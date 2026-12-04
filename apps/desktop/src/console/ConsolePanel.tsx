// ConsolePanel.tsx: everything the run wrote, each row with the line that wrote it.
//
// Why it exists: BUILD_BRIEF section 3.1 (a console with the originating line)
// and section 3.1 again (errors appear in the console too). `console.group`
// indents. A row's line number moves the editor's cursor to that line.
// Talks to: the controller (the tab's shown run) and `entry.ts`.

import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Tab } from '../state/controller';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './ConsolePanel.module.css';
import { describeEntry } from './entry';

/** Props for {@link ConsolePanel}. */
export interface ConsolePanelProps {
  /** The tab whose console to show. */
  tab: Tab;
  /** The tab's editor, to jump to a line. */
  view: EditorView | null;
}

/**
 * Moves the editor's cursor to the start of `line` and focuses it.
 * @param view the editor
 * @param line 1-based line
 */
export function goToLine(view: EditorView | null, line: number): void {
  if (!view || line < 1 || line > view.state.doc.lines) return;
  const pos = view.state.doc.line(line).from;
  view.dispatch({
    selection: EditorSelection.cursor(pos),
    effects: EditorView.scrollIntoView(pos, { y: 'center' }),
  });
  view.focus();
}

/** The console panel's content. */
export function ConsolePanel({ tab, view }: ConsolePanelProps) {
  const controller = useController();
  const run = useStore(controller.runs, (all) => all[tab.id]?.shown);
  if (!run || run.console.length === 0) {
    return <p className={styles.empty}>{strings.panel.emptyConsole}</p>;
  }
  return (
    <ol className={styles.list}>
      {run.console.map((entry) => {
        const { text, tone } = describeEntry(entry, run);
        return (
          <li
            key={entry.id}
            className={styles.entry}
            data-tone={tone}
            style={{ '--depth': entry.depth } as React.CSSProperties}
          >
            {entry.line === null ? (
              <span className={styles.line} aria-hidden="true" />
            ) : (
              <button
                type="button"
                className={styles.line}
                aria-label={strings.panel.lineLink(entry.line)}
                onClick={() => goToLine(view, entry.line as number)}
              >
                {entry.line}
              </button>
            )}
            {entry.error?.stack ? (
              <details className={styles.details}>
                <summary>{text}</summary>
                <pre className={styles.stack}>{entry.error.stack}</pre>
              </details>
            ) : (
              <span className={styles.text}>{text}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
