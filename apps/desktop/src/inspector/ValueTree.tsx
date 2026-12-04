// ValueTree.tsx: an expandable, keyboard-operable tree of one value.
//
// Why it exists: the value inspector (BUILD_BRIEF section 3.1). Follows the
// WAI-ARIA Authoring Practices tree view pattern
// (https://www.w3.org/WAI/ARIA/apg/patterns/treeview/), drawn as a flat list
// of rows with `aria-level`: Up and Down move, Right opens or moves to the
// first child, Left closes or moves to the parent, Home and End jump, Enter
// toggles. Opening a truncated value asks the runner for its next level.
// Talks to: `tree.ts` (which rows to draw), `format.ts`, and `onFetch`.

import type { Preview } from '@jolt/protocol';
import { ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { formatPreview } from '../results/format';
import { type TreeRow, visibleRows } from './tree';
import styles from './ValueTree.module.css';

/** Props for {@link ValueTree}. */
export interface ValueTreeProps {
  /** The value at the root. */
  value: Preview;
  /** Replies to `expand` so far, by handle. */
  expanded: Map<number, Preview>;
  /** Asks for the next level of a truncated value. */
  onFetch(handle: number): void;
  /** Accessible name of the tree. */
  label: string;
}

/** A tree view of one value. */
export function ValueTree({ value, expanded, onFetch, label }: ValueTreeProps) {
  const [open, setOpen] = useState(() => new Set(['root']));
  const [active, setActive] = useState('root');
  const list = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => visibleRows(value, open, expanded), [value, open, expanded]);
  const current = rows.find((r) => r.id === active) ?? rows[0];

  const toggle = (row: TreeRow, to = !row.open) => {
    if (!row.openable) return;
    if (to && row.fetch !== null) onFetch(row.fetch);
    setOpen((before) => {
      const next = new Set(before);
      if (to) next.add(row.id);
      else next.delete(row.id);
      return next;
    });
  };

  const focus = (id: string) => {
    setActive(id);
    list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
  };

  // Keep keyboard focus on the active row when rows appear or vanish around it.
  useEffect(() => {
    if (list.current?.contains(document.activeElement)) focus(current.id);
  });

  const onKeyDown = (event: KeyboardEvent, row: TreeRow) => {
    const index = rows.indexOf(row);
    const parent = rows.slice(0, index).findLast((r) => r.level === row.level - 1);
    const moves: Record<string, () => void> = {
      ArrowDown: () => rows[index + 1] && focus(rows[index + 1].id),
      ArrowUp: () => rows[index - 1] && focus(rows[index - 1].id),
      Home: () => focus(rows[0].id),
      End: () => focus(rows[rows.length - 1].id),
      ArrowRight: () =>
        row.open ? rows[index + 1] && focus(rows[index + 1].id) : toggle(row, true),
      ArrowLeft: () => (row.open ? toggle(row, false) : parent && focus(parent.id)),
      Enter: () => toggle(row),
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      move();
    }
  };

  return (
    <div ref={list} role="tree" aria-label={label} className={styles.tree}>
      {rows.map((row) => (
        <div
          key={row.id}
          data-id={row.id}
          role="treeitem"
          aria-level={row.level}
          aria-posinset={row.position}
          aria-setsize={row.siblings}
          aria-expanded={row.openable ? row.open : undefined}
          aria-selected={row.id === current.id}
          tabIndex={row.id === current.id ? 0 : -1}
          className={styles.row}
          style={{ '--level': row.level } as React.CSSProperties}
          onClick={() => {
            setActive(row.id);
            toggle(row);
          }}
          onKeyDown={(event) => onKeyDown(event, row)}
        >
          <span className={styles.twisty} aria-hidden="true">
            {row.openable && <ChevronRight size={12} data-open={row.open || undefined} />}
          </span>
          <RowContent row={row} />
        </div>
      ))}
    </div>
  );
}

function RowContent({ row }: { row: TreeRow }) {
  const { child } = row;
  if (child.kind === 'note') return <span className={styles.note}>{child.text}</span>;
  if (child.kind === 'text') {
    return (
      <span className={styles.entry}>
        <span className={styles.key}>{child.key}</span>
        <pre className={styles.block}>{child.text}</pre>
      </span>
    );
  }
  return (
    <span className={styles.entry}>
      {row.level > 1 && <span className={styles.key}>{child.key}</span>}
      <span className={styles.value} data-kind={child.value.kind}>
        {formatPreview(child.value)}
      </span>
    </span>
  );
}
