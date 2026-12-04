// registry.ts: the output viewers, one way each to show a value.
//
// Why it exists: BUILD_BRIEF section 7 makes "output viewer" an extension
// point: a React component registered against a value kind (ADR 0024). The
// inspector offers every viewer whose `applies` accepts the value, first one
// chosen, so the most specific viewers come first and the tree, which shows
// anything, comes last. To add a viewer: write its component, add an entry
// here, and add its title to `strings.viewers.titles`.
// Talks to: the inspector, which draws the chosen viewer.

import type { Preview } from '@jolt/protocol';
import type { ComponentType } from 'react';
import { ValueTree } from '../inspector/ValueTree';
import type { strings } from '../strings';
import { isJson, JsonViewer } from './JsonViewer';
import { isResponse, ResponseViewer } from './ResponseViewer';
import { isTable, Table } from './Table';

/** The id of a viewer, such as `table`; each has a title in `strings.viewers.titles`. */
export type ViewerId = keyof typeof strings.viewers.titles;

/** What every viewer is given. */
export interface ViewerProps {
  /** The value to show. */
  value: Preview;
  /** Replies to `expand` so far, by handle, for values the runner cut short. */
  expanded: Map<number, Preview>;
  /** Asks the runner for the next level of a value it cut short. */
  onFetch(handle: number): void;
  /** Accessible name of the view, such as "Value from line 9". */
  label: string;
}

/** One way to show a value. */
export interface Viewer {
  /** Stable id, and the key of its title. */
  id: ViewerId;
  /** Whether this viewer can show `value`. */
  applies(value: Preview): boolean;
  /** Draws the value. */
  Component: ComponentType<ViewerProps>;
}

/** Every viewer, most specific first; the tree, which shows anything, is last. */
export const VIEWERS: readonly Viewer[] = [
  { id: 'table', applies: isTable, Component: Table },
  { id: 'json', applies: isJson, Component: JsonViewer },
  { id: 'response', applies: isResponse, Component: ResponseViewer },
  { id: 'tree', applies: () => true, Component: ValueTree },
];

/**
 * The viewers that can show `value`, in the order they are offered.
 * @param value the value
 */
export function viewersFor(value: Preview): Viewer[] {
  return VIEWERS.filter((viewer) => viewer.applies(value));
}
