// History.tsx: every value or print one line produced, listed under that line.
//
// Why it exists: a line inside a loop shows only its latest result beside it.
// Opening the line's history lists them all, oldest first, one per code line,
// in the room the editor makes under the line (`editor/history.ts`), so the
// results below stay on their own lines.
// Talks to: `rows.ts` (each row's history); `ResultsColumn.tsx` places it.

import { strings } from '../strings';
import styles from './ResultsColumn.module.css';
import { type Row, shownText } from './rows';

/** Entries listed at most; a longer history ends with a count of the rest. */
export const HISTORY_LIMIT = 50;

/** Results the line produced that the list does not show (past the limit, or never kept). */
function notShown(row: Row): number {
  return (row.count ?? row.history.length) - Math.min(row.history.length, HISTORY_LIMIT);
}

/**
 * How many code lines the open history of `row` takes: 0 when there is
 * nothing to list, because the line produced one result or none.
 * @param row the line's row, or null for a line without one
 */
export function historyRows(row: Row | null): number {
  if (!row || row.history.length < 2) return 0;
  return Math.min(row.history.length, HISTORY_LIMIT) + (notShown(row) > 0 ? 1 : 0);
}

/** The open history of one line. Render it only when {@link historyRows} is above 0. */
export function HistoryList({ row }: { row: Row }) {
  const more = notShown(row);
  return (
    <ol className={styles.history} aria-label={strings.results.historyLabel(row.line)}>
      {row.history.slice(0, HISTORY_LIMIT).map((entry, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: an entry is its loop pass, so its position is its identity.
        <li key={index} className={styles.historyItem} data-kind={entry.kind} title={entry.text}>
          <span className={styles.ordinal} aria-hidden="true">
            {index + 1}
          </span>
          <span className={styles.text}>{shownText({ ...row, ...entry })}</span>
        </li>
      ))}
      {more > 0 && <li className={styles.historyMore}>{strings.results.historyMore(more)}</li>}
    </ol>
  );
}
