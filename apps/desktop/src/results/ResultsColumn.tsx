// ResultsColumn.tsx: each line's result, on that line's baseline.
//
// Why it exists: the signature of the app (DESIGN.md, "The Shared Baseline
// Rule"). Rows are positioned from CodeMirror's own line geometry and moved
// with the editor's scroll, so a result never drifts from its line and never
// shifts layout. Only rows in the editor's viewport are rendered.
// Keyboard: one tab stop; Up and Down move between results (scrolling the
// editor when needed); Enter opens the result in the inspector; Right and Left
// open and close the history of a line that produced several results.
// While the tab compares runtimes (ADR 0024) each line also shows the other
// runtimes' results in their own columns; the tab's own stays the focusable one.
// Talks to: the editor's view (geometry, scroll, history bands), the controller
// (selection), `rows.ts`, `History.tsx`, `useComparison`.

import type { EditorView } from '@codemirror/view';
import { ChevronRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { historyBands, setHistoryBands } from '../editor/history';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { runtimeName } from '../state/session';
import { useStore } from '../state/store';
import { strings } from '../strings';
import { HistoryList, historyRows } from './History';
import styles from './ResultsColumn.module.css';
import { type Row, rows as rowsOf, shownText } from './rows';
import type { TabComparison } from './useComparison';

/** One line of the column: the tab's own row, and the other runtimes' when comparing. */
interface Line {
  own: Row | null;
  others: (Row | null)[];
  /** Compared runtimes disagree on this line. */
  differs: boolean;
  /** Compared runtimes, all finished, agree on this line. */
  agrees: boolean;
}

function linesOf(own: Map<number, Row>, compared: TabComparison | null): Map<number, Line> {
  const out = new Map<number, Line>();
  if (!compared) {
    for (const [line, row] of own)
      out.set(line, { own: row, others: [], differs: false, agrees: false });
    return out;
  }
  const settled = compared.comparison.differing !== null;
  for (const [line, { cells, differs }] of compared.comparison.lines) {
    out.set(line, { own: cells[0], others: cells.slice(1), differs, agrees: settled && !differs });
  }
  return out;
}

/** Props for {@link ResultsColumn}. */
export interface ResultsColumnProps {
  /** The tab whose results to show. */
  tab: Tab;
  /** The tab's editor view, once it exists. */
  view: EditorView | null;
  /** Changes whenever line positions may have changed; triggers a re-layout. */
  geometry: number;
  /** The tab's comparison across runtimes, or null when it runs on one. */
  compared: TabComparison | null;
}

/** A line only other runtimes reported on: the own column is empty but still focusable. */
function empty(line: number): Row {
  return {
    line,
    kind: 'value',
    text: '',
    count: null,
    history: [],
    changed: false,
    outdated: false,
  };
}

/** The results column beside the editor. */
export function ResultsColumn({ tab, view, geometry, compared }: ResultsColumnProps) {
  const controller = useController();
  const run = useStore(controller.runs, (all) => all[tab.id]);
  const selection = useStore(controller.app, (s) => s.selection);
  const inner = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [focusLine, setFocusLine] = useState<number | null>(null);
  const all = useMemo(() => linesOf(rowsOf(run), compared), [run, compared]);
  const lines = useMemo(() => [...all.keys()].sort((a, b) => a - b), [all]);
  const outdated = run?.stale ?? false;

  // Follow the editor's vertical scroll without re-rendering.
  useEffect(() => {
    if (!view) return;
    const follow = () => {
      if (inner.current)
        inner.current.style.transform = `translateY(${-view.scrollDOM.scrollTop}px)`;
    };
    follow();
    view.scrollDOM.addEventListener('scroll', follow, { passive: true });
    return () => view.scrollDOM.removeEventListener('scroll', follow);
  }, [view]);

  const placed = useMemo(() => {
    if (!view) return [];
    void geometry; // Positions are read from the view; `geometry` says they may have moved.
    const doc = view.state.doc;
    const first = doc.lineAt(view.viewport.from).number;
    const last = doc.lineAt(view.viewport.to).number;
    const padding = view.documentPadding.top;
    const open = historyBands(view.state);
    return lines.flatMap((line) => {
      const entry = all.get(line);
      if (!entry || line < first || line > last || line > doc.lines) return [];
      const top = view.lineBlockAt(doc.line(line).from).top + padding;
      return [{ line, entry, top, open: open.has(line) }];
    });
  }, [view, geometry, lines, all]);

  // An open history takes as many lines as its list. It closes when its line no longer
  // has several results, and while runtimes are compared (their columns have no room).
  useEffect(() => {
    if (!view) return;
    const open = historyBands(view.state);
    if (open.size === 0) return;
    const next = compared
      ? []
      : [...open.keys()]
          .map((line) => [line, historyRows(all.get(line)?.own ?? null)] as const)
          .filter(([, rows]) => rows > 0);
    const same = next.length === open.size && next.every(([line, n]) => open.get(line) === n);
    if (!same) view.dispatch({ effects: setHistoryBands.of(next) });
  }, [view, all, compared]);

  const toggle = (line: number) => {
    if (!view) return;
    const open = historyBands(view.state);
    if (open.has(line)) open.delete(line);
    else open.set(line, historyRows(all.get(line)?.own ?? null));
    view.dispatch({ effects: setHistoryBands.of([...open]) });
  };

  const tabStop = active !== null && all.has(active) ? active : (lines[0] ?? null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `placed` changes when the target row renders, which is when it can take focus.
  useLayoutEffect(() => {
    if (focusLine === null) return;
    const button = inner.current?.querySelector<HTMLButtonElement>(`[data-line="${focusLine}"]`);
    if (button) {
      button.focus({ preventScroll: true });
      setFocusLine(null);
    }
  }, [focusLine, placed]);

  const move = (from: number, step: 1 | -1) => {
    const index = lines.indexOf(from) + step;
    const line = lines[index];
    if (line === undefined || !view) return;
    setActive(line);
    const pos = view.state.doc.line(line).from;
    const block = view.lineBlockAt(pos);
    const { scrollTop, clientHeight } = view.scrollDOM;
    if (block.top < scrollTop || block.bottom > scrollTop + clientHeight) {
      view.scrollDOM.scrollTop = Math.max(0, block.top - clientHeight / 2);
    }
    setFocusLine(line);
  };

  return (
    <section
      className={styles.column}
      aria-label={strings.results.label}
      aria-description={outdated ? strings.results.outdated : undefined}
      onWheel={(event) => view?.scrollDOM.scrollBy({ top: event.deltaY, left: event.deltaX })}
      // The column itself must never scroll, or results drift off their lines.
      // The browser still scrolls it to show a focused row (Tab, a screen
      // reader), so that scroll is handed to the editor, which the column follows.
      onScroll={(event) => {
        const column = event.currentTarget;
        if (view) view.scrollDOM.scrollTop += column.scrollTop;
        column.scrollTop = 0;
      }}
    >
      <ul ref={inner} className={styles.inner} style={{ height: view ? view.contentHeight : 0 }}>
        {placed.map(({ line, entry, top, open }) => {
          const row = entry.own ?? empty(line);
          const listable = !compared && historyRows(row) > 0;
          // The visible count (×3) is part of the name too, so speech matches the screen (WCAG 2.5.3).
          const count =
            row.count === null
              ? ''
              : ` ${strings.results.more(row.count)}, ${strings.results.moreLabel(row.count)}`;
          const label = compared
            ? strings.compare.rowLabel(
                line,
                [entry.own, ...entry.others].map((cell, i) =>
                  strings.compare.cell(runtimeName(compared.runtimes[i]), cell?.text ?? null),
                ),
                entry.differs,
              )
            : (row.kind === 'error'
                ? strings.results.errorLabel(row.line, row.text)
                : strings.results.lineLabel(row.line, row.text)) +
              count +
              (listable ? `, ${strings.results.historyHint(open)}` : '');
          // The same notes for the tooltip (full text, as rows are cut to fit) and screen readers.
          const notes = [
            row.changed ? strings.results.changed : null,
            row.outdated ? strings.results.outdatedRow : null,
          ].filter((note) => note !== null);
          return (
            <li
              key={line}
              className={styles.item}
              style={{
                top,
                gridTemplateColumns: compared
                  ? `repeat(${compared.runtimes.length}, minmax(0, 1fr))`
                  : undefined,
              }}
              data-outdated={row.outdated || undefined}
              data-open={open || undefined}
              data-compare={compared ? true : undefined}
              data-differs={entry.differs || undefined}
              data-agrees={entry.agrees || undefined}
            >
              {row.changed && <span className={styles.bar} aria-hidden="true" />}
              <button
                type="button"
                data-line={row.line}
                data-kind={row.kind}
                className={styles.row}
                tabIndex={row.line === tabStop ? 0 : -1}
                aria-label={[label, ...notes].join(', ')}
                title={[row.text, ...notes].join('\n')}
                aria-current={
                  selection?.tab === tab.id && selection.line === row.line ? 'true' : undefined
                }
                onFocus={() => setActive(row.line)}
                onClick={() => controller.select(tab.id, row.line)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    move(row.line, event.key === 'ArrowDown' ? 1 : -1);
                  } else if (listable && event.key === (open ? 'ArrowLeft' : 'ArrowRight')) {
                    event.preventDefault();
                    toggle(row.line);
                  }
                }}
              >
                <span className={styles.text}>{shownText(row)}</span>
                {row.count !== null && (
                  <span className={styles.count} title={strings.results.moreLabel(row.count)}>
                    {strings.results.more(row.count)}
                  </span>
                )}
              </button>
              {/* For the pointer; the keyboard uses Right and Left on the row, so one tab stop stays. */}
              {listable && (
                <button
                  type="button"
                  className={styles.toggle}
                  tabIndex={-1}
                  aria-expanded={open}
                  aria-label={strings.results.historyToggle(row.line, open)}
                  title={strings.results.historyToggle(row.line, open)}
                  onClick={() => toggle(row.line)}
                >
                  <ChevronRight size={14} data-open={open || undefined} aria-hidden="true" />
                </button>
              )}
              {listable && open && <HistoryList row={row} />}
              {/* The own row's name already carries these, so they are not read twice. */}
              {entry.others.map((cell, i) => (
                <span
                  key={compared?.runtimes[i + 1].path ?? i}
                  className={styles.cell}
                  data-kind={cell?.kind}
                  title={cell?.text}
                  aria-hidden="true"
                >
                  {cell && shownText(cell)}
                </span>
              ))}
            </li>
          );
        })}
      </ul>
      {/* Rules between the runtimes' columns run the full height, empty lines included. */}
      {compared?.runtimes.slice(1).map((runtime, i) => (
        <span
          key={runtime.path}
          className={styles.rule}
          style={{ left: `${((i + 1) * 100) / compared.runtimes.length}%` }}
          aria-hidden="true"
        />
      ))}
    </section>
  );
}
