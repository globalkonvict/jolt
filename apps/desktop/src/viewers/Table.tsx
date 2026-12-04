// Table.tsx: an array of rows (objects or arrays) as a listing with one column per key.
//
// Why it exists: the table viewer in the inspector and `console.table` in the
// console both print this one component (BUILD_BRIEF section 3.3, ADR 0024).
// Columns are the union of keys in first-seen order, or array positions.
// Talks to: `formatPreview` for cells; styled like the packages listing.

import type { Preview } from '@jolt/protocol';
import { formatPreview } from '../results/format';
import { strings } from '../strings';
import type { ViewerProps } from './registry';
import styles from './Table.module.css';

/** Props for {@link Table}: a viewer's props, plus the column list `console.table` takes. */
export interface TableProps extends Pick<ViewerProps, 'value' | 'label'> {
  /** Show only these columns, in this order. */
  columns?: string[];
}

/**
 * Whether the table viewer can show `value`: a non-empty array whose items are
 * all objects, or all arrays.
 * @param value the value
 */
export function isTable(value: Preview): boolean {
  if (value.kind !== 'array' || value.items.length === 0) return false;
  const first = value.items[0].kind;
  return (first === 'object' || first === 'array') && value.items.every((i) => i.kind === first);
}

type Row = Map<string, string>;

function rowOf(item: Preview): Row {
  const cells: Row = new Map();
  if (item.kind === 'object')
    for (const e of item.entries) cells.set(e.key, formatPreview(e.value));
  else if (item.kind === 'array') {
    item.items.forEach((v, i) => {
      cells.set(strings.viewers.column(i), formatPreview(v));
    });
  }
  return cells;
}

/** The listing. Draws nothing for a value the table viewer does not apply to. */
export function Table({ value, label, columns }: TableProps) {
  if (value.kind !== 'array' || !isTable(value)) return null;
  const rows = value.items.map(rowOf);
  const heads = columns ?? [...new Set(rows.flatMap((r) => [...r.keys()]))];
  const more = value.handle !== null ? value.length - value.items.length : 0;
  return (
    <section
      className={styles.scroll}
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls sideways must take focus so the keyboard can scroll it.
      tabIndex={0}
    >
      <table className={styles.table}>
        <thead>
          <tr className={styles.headRow}>
            <th scope="col">{strings.viewers.index}</th>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity but their position.
            <tr key={i} className={styles.row}>
              <th scope="row" className={styles.index}>
                {i}
              </th>
              {heads.map((head) => (
                <td key={head} className={styles.cell}>
                  {row.get(head)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {more > 0 && <p className={styles.more}>{strings.viewers.moreRows(more)}</p>}
    </section>
  );
}
