// ViewerTabs.tsx: the row of tabs that picks how the inspector shows a value.
//
// Why it exists: when more than the tree applies, the user chooses a view of
// the one value (shape brief, M4). Follows the WAI-ARIA tabs pattern
// (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/): Left, Right, Home and End
// move between tabs.
// Talks to: the inspector, which holds the choice.

import type { KeyboardEvent } from 'react';
import { useRef } from 'react';
import { strings } from '../strings';
import type { Viewer, ViewerId } from '../viewers/registry';
import styles from './Inspector.module.css';

/** The id of the panel the viewer tabs control; the inspector gives it to the shown viewer's wrapper. */
export const VIEWER_PANEL_ID = 'viewer-panel';

/** The id of a viewer's tab, which names the panel while that viewer is shown. */
export const viewerTabId = (id: ViewerId) => `viewer-tab-${id}`;

/** Props for {@link ViewerTabs}. */
export interface ViewerTabsProps {
  /** The viewers that apply, in order. */
  viewers: Viewer[];
  /** The shown viewer. */
  current: ViewerId;
  /** Called with the viewer the user picked. */
  onPick(id: ViewerId): void;
}

/** The viewer tabs. */
export function ViewerTabs({ viewers, current, onPick }: ViewerTabsProps) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    const at = viewers.findIndex((v) => v.id === current);
    const to: Record<string, number> = {
      ArrowLeft: (at + viewers.length - 1) % viewers.length,
      ArrowRight: (at + 1) % viewers.length,
      Home: 0,
      End: viewers.length - 1,
    };
    if (!(event.key in to)) return;
    event.preventDefault();
    const next = viewers[to[event.key]].id;
    onPick(next);
    list.current?.querySelector<HTMLElement>(`[data-viewer="${next}"]`)?.focus();
  };
  return (
    <div ref={list} role="tablist" aria-label={strings.viewers.label} className={styles.viewerTabs}>
      {viewers.map((v) => (
        <button
          key={v.id}
          type="button"
          role="tab"
          id={viewerTabId(v.id)}
          aria-controls={VIEWER_PANEL_ID}
          data-viewer={v.id}
          aria-selected={v.id === current}
          tabIndex={v.id === current ? 0 : -1}
          className={styles.viewerTab}
          onClick={() => onPick(v.id)}
          onKeyDown={onKeyDown}
        >
          {strings.viewers.titles[v.id]}
        </button>
      ))}
    </div>
  );
}
