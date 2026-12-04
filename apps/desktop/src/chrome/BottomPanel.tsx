// BottomPanel.tsx: the Console, Inspector and Packages panel under the editor.
//
// Why it exists: the shape brief keeps the console collapsed to a one-line bar
// that shows the latest entry and its line, so code and results keep the
// space; the panel expands on demand. Tabs follow the WAI-ARIA tabs pattern
// (https://www.w3.org/WAI/ARIA/apg/patterns/tabs/): Left and Right switch tabs.
// Talks to: the controller, `ConsolePanel`, `Inspector`.

import type { EditorView } from '@codemirror/view';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type KeyboardEvent, memo, useRef } from 'react';
import { ConsolePanel, goToLine } from '../console/ConsolePanel';
import { describeEntry, type Tone } from '../console/entry';
import { Inspector } from '../inspector/Inspector';
import { MissingPrompt } from '../packages/MissingPrompt';
import { PackagesPanel } from '../packages/PackagesPanel';
import { useController } from '../state/context';
import type { AppState, Tab } from '../state/controller';
import type { TabRun } from '../state/run';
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

const PANELS: AppState['panel'][] = ['console', 'inspector', 'packages'];

/**
 * What the collapsed bar shows: a syntax error first, otherwise the newest
 * console entry. Stop notices are left out; the status line already says them.
 */
function latestOf(
  tabRun: TabRun | undefined,
): { line: number | null; text: string; tone: Tone; outdated: boolean } | null {
  const problem = tabRun?.problems[0];
  if (problem) {
    const text = `SyntaxError: ${problem.message}`;
    return { line: problem.line, text, tone: 'error', outdated: false };
  }
  const run = tabRun?.shown;
  const entry = run?.console.findLast((e) => e.method !== 'stopped');
  if (!run || !entry) return null;
  return { line: entry.line, ...describeEntry(entry, run), outdated: tabRun?.stale ?? false };
}

/**
 * The bottom panel. Memoised: the window re-renders whenever the editor's line
 * geometry changes (scrolling renders new lines), and a long console must not
 * be formatted again each time.
 */
export const BottomPanel = memo(function BottomPanel({ tab, view }: BottomPanelProps) {
  const controller = useController();
  const panel = useStore(controller.app, (s) => s.panel);
  const open = useStore(controller.app, (s) => s.panelOpen);
  const tabRun = useStore(controller.runs, (all) => all[tab.id]);
  const run = tabRun?.shown;
  const tabs = useRef<HTMLDivElement>(null);
  const latest = latestOf(tabRun);
  const missing = (tabRun?.missing.length ?? 0) > 0;

  const onTabKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const step = event.key === 'ArrowLeft' ? PANELS.length - 1 : 1;
    const next = PANELS[(PANELS.indexOf(panel) + step) % PANELS.length];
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
              {name === 'console'
                ? strings.panel.console
                : name === 'inspector'
                  ? strings.panel.inspector
                  : strings.packages.tab}
              {name === 'console' && run && run.console.length > 0 && (
                <span className={styles.badge}>{run.console.length}</span>
              )}
            </button>
          ))}
        </div>
        {!open && missing && <MissingPrompt tab={tab} view={view} compact />}
        {!open && !missing && latest && (
          <button
            type="button"
            className={styles.latest}
            data-tone={latest.tone}
            data-outdated={latest.outdated || undefined}
            onClick={() =>
              latest.line === null ? controller.showPanel('console') : goToLine(view, latest.line)
            }
          >
            {latest.line !== null && <span className={styles.latestLine}>{latest.line}</span>}
            <span className={styles.latestText}>{latest.text}</span>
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
          {panel === 'console' && (
            <>
              <MissingPrompt tab={tab} view={view} />
              <ConsolePanel tab={tab} view={view} />
            </>
          )}
          {panel === 'inspector' && <Inspector />}
          {panel === 'packages' && <PackagesPanel tab={tab} view={view} />}
        </div>
      )}
    </section>
  );
});
