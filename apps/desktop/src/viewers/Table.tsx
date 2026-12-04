// Table.tsx: an array or object of rows as a listing with one column per key.
//
// Why it exists: the table viewer in the inspector and `console.table` in the
// console both print this one component (BUILD_BRIEF section 3.3, ADR 0024).
// Columns are the union of keys in first-seen order, or array positions; as in
// Node.js, rows that are plain values go in a last "Values" column.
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

/**
 * Whether `console.table` prints `value` as a table: like Node.js, any
 * non-empty array or object, whose items or properties become the rows.
 * @param value the first argument of the call
 */
export function isConsoleTable(value: Preview | undefined): boolean {
  return value !== undefined && rowsOf(value).length > 0;
}

/** An array's items by position, or an object's properties by key. */
function rowsOf(value: Preview): [string, Preview][] {
  if (value.kind === 'array') return value.items.map((item, i) => [String(i), item]);
  if (value.kind === 'object') return value.entries.map((e) => [e.key, e.value]);
  return [];
}

const VALUES = strings.viewers.values;

function cellsOf(item: Preview): Map<string, string> {
  const cells = new Map<string, string>();
  if (item.kind === 'object')
    for (const e of item.entries) cells.set(e.key, formatPreview(e.value));
  else if (item.kind === 'array') {
    item.items.forEach((v, i) => {
      cells.set(strings.viewers.column(i), formatPreview(v));
    });
  } else cells.set(VALUES, formatPreview(item));
  return cells;
}

/** The listing. Draws nothing for a value with no rows. */
export function Table({ value, label, columns }: TableProps) {
  const rows = rowsOf(value).map(([index, item]) => ({ index, cells: cellsOf(item) }));
  if (rows.length === 0) return null;
  const keys = new Set(rows.flatMap((r) => [...r.cells.keys()]));
  const heads =
    columns ?? [...keys].filter((k) => k !== VALUES).concat(keys.has(VALUES) ? [VALUES] : []);
  const more =
    value.kind === 'array' && value.handle !== null ? value.length - value.items.length : 0;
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
          {rows.map((row) => (
            <tr key={row.index} className={styles.row}>
              <th scope="row" className={styles.index}>
                {row.index}
              </th>
              {heads.map((head) => (
                <td key={head} className={styles.cell}>
                  {row.cells.get(head)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {more > 0 && <p className={styles.more}>{strings.viewers.moreRows(more)}</p>}
      {value.kind === 'object' && value.handle !== null && (
        <p className={styles.more}>{strings.viewers.moreProperties}</p>
      )}
    </section>
  );
}
