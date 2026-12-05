// ConsolePanel.tsx: everything the run wrote, each row with the line that wrote it.
//
// Why it exists: BUILD_BRIEF section 3.1 (a console with the originating line;
// errors, syntax errors included, appear in the console too). `console.group`
// indents. A row's line number moves the editor's cursor to that line. Rows
// from a run of older code are set as outdated, like the results column. The
// newest entry stays in view unless the person scrolled up.
// Talks to: the controller (the tab's shown run) and `entry.ts`.

import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatArgs } from '../results/format';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import type { RunData } from '../state/run';
import { useStore } from '../state/store';
import { strings } from '../strings';
import { isConsoleTable, Table } from '../viewers/Table';
import styles from './ConsolePanel.module.css';
import { describeEntry } from './entry';
import { isGroup, MAX_INDENT, visibleEntries } from './groups';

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
  const tabRun = useStore(controller.runs, (all) => all[tab.id]);
  const run = tabRun?.shown;
  const problems = tabRun?.problems ?? [];
  const empty = problems.length === 0 && (!run || run.console.length === 0);
  const list = useStickToEnd(empty, `${run?.token}:${run?.console.length}:${problems.length}`);
  if (empty) {
    return <p className={styles.empty}>{strings.panel.emptyConsole}</p>;
  }
  return (
    <ol ref={list} className={styles.list}>
      {problems.map((problem) => (
        <li
          key={`problem:${problem.line}:${problem.column}`}
          className={styles.entry}
          data-tone="error"
        >
          <button
            type="button"
            className={styles.line}
            aria-label={strings.panel.lineLink(problem.line)}
            onClick={() => goToLine(view, problem.line)}
          >
            {problem.line}
          </button>
          <span className={styles.text}>SyntaxError: {problem.message}</span>
        </li>
      ))}
      {run && <Entries key={run.token} run={run} stale={tabRun?.stale ?? false} view={view} />}
    </ol>
  );
}

/**
 * Keeps the newest entry in view, as the collapsed bar showed it, unless the person
 * scrolled up to read older ones. `changed` is any value that differs when entries arrive.
 */
function useStickToEnd(empty: boolean, changed: string) {
  const list = useRef<HTMLOListElement>(null);
  const atEnd = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `empty` is the trigger: the list (and its scroll box) appears.
  useEffect(() => {
    const box = list.current?.parentElement;
    if (!box) return;
    // A new list starts at its newest entry; the scroll that emptied the last one went unheard.
    atEnd.current = true;
    const onScroll = () => {
      atEnd.current = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
    };
    box.addEventListener('scroll', onScroll);
    return () => box.removeEventListener('scroll', onScroll);
  }, [empty]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `changed` is the trigger: new entries.
  useLayoutEffect(() => {
    const box = list.current?.parentElement;
    if (box && atEnd.current) box.scrollTop = box.scrollHeight;
  }, [changed]);
  return list;
}

/** The run's entries, with groups that open and close. Keyed by run: entry ids restart each run. */
function Entries({ run, stale, view }: { run: RunData; stale: boolean; view: EditorView | null }) {
  const [flipped, setFlipped] = useState<ReadonlySet<number>>(new Set());
  const flip = (id: number) =>
    setFlipped((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return visibleEntries(run.console, flipped).map(({ entry, open }) => {
    const { text, tone } = describeEntry(entry, run);
    const columns = entry.args[1];
    const table = entry.method === 'table' && isConsoleTable(entry.args[0]);
    const label = formatArgs(entry.args) || strings.console.unnamedGroup;
    return (
      <li
        key={entry.id}
        className={styles.entry}
        data-tone={tone}
        data-outdated={stale || undefined}
        style={{ '--depth': Math.min(entry.depth, MAX_INDENT) } as React.CSSProperties}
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
        {isGroup(entry) ? (
          <button
            type="button"
            className={styles.group}
            aria-expanded={open}
            aria-label={strings.console.group(label, open)}
            onClick={() => flip(entry.id)}
          >
            <ChevronRight
              size={12}
              aria-hidden="true"
              className={styles.chevron}
              data-open={open || undefined}
            />
            <span>{label}</span>
          </button>
        ) : table ? (
          <div className={styles.table}>
            <Table
              value={entry.args[0]}
              label={strings.console.table}
              columns={
                columns?.kind === 'array'
                  ? columns.items.flatMap((c) => (c.kind === 'string' ? [c.value] : []))
                  : undefined
              }
            />
          </div>
        ) : entry.error?.stack ? (
          <details className={styles.details}>
            <summary>
              <ChevronRight size={12} aria-hidden="true" className={styles.chevron} />
              <span>{text}</span>
            </summary>
            <pre className={styles.stack}>{entry.error.stack}</pre>
          </details>
        ) : (
          <span
            className={entry.method === 'stopped' ? `${styles.text} ${styles.notice}` : styles.text}
          >
            {text}
          </span>
        )}
      </li>
    );
  });
}
