// BottomPanel.tsx: the Console and Inspector panel under the editor.
//
// Why it exists: the shape brief keeps the console collapsed to a one-line bar
// that shows the latest entry and its line, so code and results keep the
// space; the panel expands on demand. Tabs follow the WAI-ARIA tabs pattern
// (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/): Left and Right switch tabs.
// Talks to: the controller, `ConsolePanel`, `Inspector`.

import type { EditorView } from '@codemirror/view';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type KeyboardEvent, useRef } from 'react';
import { ConsolePanel, goToLine } from '../console/ConsolePanel';
import { describeEntry } from '../console/entry';
import { Inspector } from '../inspector/Inspector';
import type { AppState, Tab } from '../state/controller';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './BottomPanel.module.css';

/** Props for {@link BottomPanel}. */
export interface BottomPanelProps {
  /** The active tab. */
  tab: Tab;
  /** Its editor, for jumping to lines. */
  view: EditorView | null;
}

const PANELS: AppState['panel'][] = ['console', 'inspector'];

/** The bottom panel. */
export function BottomPanel({ tab, view }: BottomPanelProps) {
  const controller = useController();
  const panel = useStore(controller.app, (s) => s.panel);
  const open = useStore(controller.app, (s) => s.panelOpen);
  const run = useStore(controller.runs, (all) => all[tab.id]?.shown);
  const tabs = useRef<HTMLDivElement>(null);
  const latest = run?.console.at(-1);
  const latestText = latest && run ? describeEntry(latest, run) : null;

  const onTabKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = PANELS[(PANELS.indexOf(panel) + 1) % PANELS.length];
    controller.showPanel(next);
    tabs.current?.querySelector<HTMLElement>(`[data-panel="${next}"]`)?.focus();
  };

  return (
    <section className={styles.panel} data-open={open || undefined}>
      <div className={styles.bar}>
        <div ref={tabs} role="tablist" className={styles.tabs}>
          {PANELS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`tab-${name}`}
              data-panel={name}
              aria-selected={panel === name}
              aria-controls={open && panel === name ? `panel-${name}` : undefined}
              tabIndex={panel === name ? 0 : -1}
              className={styles.tab}
              onClick={() =>
                open && panel === name ? controller.showPanel() : controller.showPanel(name)
              }
              onKeyDown={onTabKey}
            >
              {name === 'console' ? strings.panel.console : strings.panel.inspector}
              {name === 'console' && run && run.console.length > 0 && (
                <span className={styles.badge}>{run.console.length}</span>
              )}
            </button>
          ))}
        </div>
        {!open && latest && latestText && (
          <button
            type="button"
            className={styles.latest}
            data-tone={latestText.tone}
            onClick={() =>
              latest.line === null ? controller.showPanel('console') : goToLine(view, latest.line)
            }
          >
            {latest.line !== null && <span className={styles.latestLine}>{latest.line}</span>}
            <span className={styles.latestText}>{latestText.text}</span>
          </button>
        )}
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-label={open ? strings.panel.collapse : strings.panel.expand}
          onClick={() => controller.showPanel()}
        >
          {open ? (
            <ChevronDown size={14} aria-hidden="true" />
          ) : (
            <ChevronUp size={14} aria-hidden="true" />
          )}
        </button>
      </div>
      {open && (
        <div
          role="tabpanel"
          id={`panel-${panel}`}
          aria-labelledby={`tab-${panel}`}
          className={styles.body}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: APG tabs pattern: the panel takes focus when it has no focusable content.
          tabIndex={0}
        >
          {panel === 'console' ? <ConsolePanel tab={tab} view={view} /> : <Inspector />}
        </div>
      )}
    </section>
  );
}
