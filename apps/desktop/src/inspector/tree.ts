// tree.ts: turns a value preview into the rows of an expandable tree.
//
// Why it exists: the inspector shows objects, arrays, maps, sets, errors and
// promises as a tree (BUILD_BRIEF section 3.1). Which rows are visible depends
// on which nodes are open and which truncated values have been fetched; this
// works that out as a pure function, so the tree component only draws rows.
// Talks to: the generated `Preview` type and `format.ts`.

import type { Preview } from '@jolt/protocol';
import { formatPreview } from '../results/format';
import { strings } from '../strings';

/** A child of a node: a keyed value, a block of text, or a note that items were left out. */
export type Child =
  | { kind: 'value'; key: string; value: Preview }
  | { kind: 'text'; key: string; text: string }
  | { kind: 'note'; text: string };

/** One visible row of the tree. */
export interface TreeRow {
  /** Path from the root, unique in the tree, such as `root/items/3`. */
  id: string;
  /** Nesting depth; the root is 1 (as `aria-level`). */
  level: number;
  /** Position among its siblings, from 1, and how many siblings there are. */
  position: number;
  /** Number of siblings, including this row. */
  siblings: number;
  /** The row's content. */
  child: Child;
  /** Whether the row can open (a truncated value can, before its next level has arrived). */
  openable: boolean;
  /** Whether it is open. */
  open: boolean;
  /** A handle to fetch when this row opens and its value is not known yet. */
  fetch: number | null;
}

/**
 * The children of a value, or null for a value with none (a leaf).
 * Returns `undefined` for a truncated value whose next level has not arrived.
 * @param value the value
 * @param expanded replies to `expand`, by handle
 */
export function childrenOf(
  value: Preview,
  expanded: Map<number, Preview>,
): Child[] | null | undefined {
  const more = (shown: number, total: number): Child[] =>
    total > shown ? [{ kind: 'note', text: strings.inspector.itemsLeftOut(total - shown) }] : [];
  switch (value.kind) {
    case 'array':
    case 'typedArray':
    case 'set': {
      const total = value.kind === 'set' ? value.size : value.length;
      return [
        ...value.items.map((item, i): Child => ({ kind: 'value', key: String(i), value: item })),
        ...more(value.items.length, total),
      ];
    }
    case 'object':
      return [
        ...value.entries.map((e): Child => ({ kind: 'value', key: e.key, value: e.value })),
        ...(value.handle === null ? [] : [{ kind: 'note' as const, text: '…' }]),
      ];
    case 'map':
      return [
        ...value.entries.map(
          (e): Child => ({ kind: 'value', key: formatPreview(e.key), value: e.value }),
        ),
        ...more(value.entries.length, value.size),
      ];
    case 'promise':
      return value.value === null
        ? null
        : [
            {
              kind: 'value',
              key: value.state === 'rejected' ? '<reason>' : '<value>',
              value: value.value,
            },
          ];
    case 'error':
      return value.error.stack ? [{ kind: 'text', key: 'stack', text: value.error.stack }] : null;
    case 'truncated': {
      const next = expanded.get(value.handle);
      return next === undefined ? undefined : childrenOf(next, expanded);
    }
    default:
      return null;
  }
}

/**
 * The rows to draw for `root`, given which node ids are open.
 * @param root the value at the top of the tree
 * @param open ids of open rows
 * @param expanded replies to `expand`, by handle
 */
export function visibleRows(
  root: Preview,
  open: Set<string>,
  expanded: Map<number, Preview>,
): TreeRow[] {
  const rows: TreeRow[] = [];
  const add = (child: Child, id: string, level: number, position: number, siblings: number) => {
    const children = child.kind === 'value' ? childrenOf(child.value, expanded) : null;
    const isOpen = open.has(id);
    const fetch =
      child.kind === 'value' && child.value.kind === 'truncated' && children === undefined
        ? child.value.handle
        : null;
    rows.push({
      id,
      level,
      position,
      siblings,
      child,
      openable: children !== null && (children === undefined || children.length > 0),
      open: isOpen,
      fetch,
    });
    if (!isOpen) return;
    if (children === undefined) {
      rows.push({
        id: `${id}/…`,
        level: level + 1,
        position: 1,
        siblings: 1,
        child: { kind: 'note', text: strings.inspector.loading },
        openable: false,
        open: false,
        fetch: null,
      });
      return;
    }
    children?.forEach((c, i) => {
      add(c, `${id}/${c.kind === 'note' ? `note${i}` : c.key}`, level + 1, i + 1, children.length);
    });
  };
  add({ kind: 'value', key: '', value: root }, 'root', 1, 1, 1);
  return rows;
}

/**
 * What an open row shows instead of its one-line preview, which would only
 * repeat the children listed under it: `Array(120)`, `Map(2)`, `Point`.
 * Returns null for values that read the same open or closed.
 * @param value the row's value
 * @param expanded replies to `expand`, by handle
 */
export function openSummary(value: Preview, expanded: Map<number, Preview>): string | null {
  switch (value.kind) {
    case 'array':
      return `Array(${value.length})`;
    case 'typedArray':
      return `${value.constructor}(${value.length})`;
    case 'object':
      return value.constructor ?? '[Object: null prototype]';
    case 'map':
      return `Map(${value.size})`;
    case 'set':
      return `Set(${value.size})`;
    case 'promise':
      return `Promise <${value.state}>`;
    case 'truncated': {
      const next = expanded.get(value.handle);
      return next === undefined ? value.summary : openSummary(next, expanded);
    }
    default:
      return null;
  }
}
