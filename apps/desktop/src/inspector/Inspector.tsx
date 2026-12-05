// Inspector.tsx: everything one line reported, as a tree, with a stepper through loop values.
//
// Why it exists: the results column shows one line per value; the inspector
// shows all of it (BUILD_BRIEF section 3.1), fetching truncated parts on
// demand. Whatever a line reported can be opened here: a value (stepping
// through a loop's values), an error with its stack, console output, or a
// syntax error. A visible label names the line, so the panel never has to be
// matched to its result from memory. While a tab compares runtimes, every
// runtime's result for the line is listed in full, as the results column cuts them.
// Talks to: the controller (selection, expand), the comparison, the viewers.

import type { Preview } from '@jolt/protocol';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode, useState } from 'react';
import type { CompareLine } from '../results/compare';
import { type TabComparison, useComparison } from '../results/useComparison';
import { useController } from '../state/context';
import type { RunData } from '../state/run';
import { runtimeName } from '../state/session';
import { useStore } from '../state/store';
import { strings } from '../strings';
import { type ViewerId, viewersFor } from '../viewers/registry';
import styles from './Inspector.module.css';
import { VIEWER_PANEL_ID, ViewerTabs, viewerTabId } from './ViewerTabs';

/** What a line reported, in the form the inspector shows it. */
type Subject =
  | { kind: 'values'; values: Preview[] }
  | { kind: 'one'; value: Preview; source: string }
  | { kind: 'problem'; text: string };

function subjectOf(line: number, shown: RunData | null, problem: string | null): Subject | null {
  if (problem !== null) return { kind: 'problem', text: problem };
  const error = shown?.errors.get(line);
  if (error) return { kind: 'one', value: { kind: 'error', error }, source: error.name };
  const values = shown?.values.get(line)?.values;
  if (values && values.length > 0) return { kind: 'values', values };
  const logged = shown?.console.findLast((e) => e.line === line && !e.method.startsWith('group'));
  if (!logged) return null;
  const value: Preview =
    logged.args.length === 1
      ? logged.args[0]
      : { kind: 'array', length: logged.args.length, items: logged.args, handle: null };
  return {
    kind: 'one',
    value,
    source: strings.inspector.logged(logged.method, logged.args.length),
  };
}

/** The inspector panel's content. */
export function Inspector() {
  const controller = useController();
  const selection = useStore(controller.app, (s) => s.selection);
  const run = useStore(controller.runs, (all) => (selection ? all[selection.tab] : undefined));
  const tab = useStore(controller.app, (s) => s.tabs.find((t) => t.id === selection?.tab));
  const compared = useComparison(tab);
  // Both are kept per line, so another line opens on its newest value and its first viewer.
  const [picked, setPicked] = useState<{ line: string; index: number } | null>(null);
  const [choice, setChoice] = useState<{ line: string; id: ViewerId } | null>(null);
  const line = selection?.line ?? 0;
  const problem = run?.problems.find((p) => p.line === line);
  const subject =
    selection && run
      ? subjectOf(line, run.shown, problem ? `SyntaxError: ${problem.message}` : null)
      : null;
  if (!selection || !run || !subject) {
    return <p className={styles.empty}>{strings.panel.emptyInspector}</p>;
  }

  const lineKey = `${selection.tab}:${line}`;
  const values = subject.kind === 'values' ? subject.values : [];
  const mine = picked?.line === lineKey ? picked.index : null;
  const index = mine !== null && mine < values.length ? mine : values.length - 1;
  const pick = (next: number) => setPicked({ line: lineKey, index: next });
  const shown =
    subject.kind === 'values' ? values[index] : subject.kind === 'one' ? subject.value : null;
  const viewers = shown ? viewersFor(shown) : [];
  const viewer = viewers.find((v) => choice?.line === lineKey && v.id === choice.id) ?? viewers[0];
  return (
    <div className={styles.inspector}>
      <div className={styles.header}>
        <h2 className={styles.heading}>{strings.inspector.heading(line)}</h2>
        {subject.kind === 'one' && <span className={styles.source}>{subject.source}</span>}
        {viewers.length > 1 && (
          <ViewerTabs
            viewers={viewers}
            current={viewer.id}
            onPick={(id) => setChoice({ line: lineKey, id })}
          />
        )}
        {values.length > 1 && (
          <div className={styles.stepper}>
            {/* Value history (ADR 0025): drag or use the arrow keys to scrub through every recorded value. */}
            <input
              type="range"
              className={styles.scrubber}
              min={1}
              max={values.length}
              value={index + 1}
              aria-label={strings.inspector.scrub}
              aria-valuetext={strings.inspector.iteration(index + 1, values.length)}
              onChange={(event) => pick(Number(event.target.value) - 1)}
            />
            <button
              type="button"
              className={styles.step}
              aria-label={strings.inspector.previous}
              disabled={index === 0}
              onClick={() => pick(index - 1)}
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <span className={styles.position}>
              {strings.inspector.iteration(index + 1, values.length)}
            </span>
            <button
              type="button"
              className={styles.step}
              aria-label={strings.inspector.next}
              disabled={index === values.length - 1}
              onClick={() => pick(index + 1)}
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {compared && <Runtimes compared={compared} entry={compared.comparison.lines.get(line)} />}
      {subject.kind === 'problem' ? (
        <p className={styles.problem}>{subject.text}</p>
      ) : (
        shown && (
          <ViewerPanel tabbed={viewers.length > 1} id={viewer.id}>
            <viewer.Component
              key={`${lineKey}:${index}:${run.shown?.token}:${viewer.id}`}
              value={shown}
              expanded={run.shown?.expanded ?? new Map()}
              onFetch={(handle) => controller.expand(selection.tab, handle)}
              label={strings.inspector.tree(line)}
            />
          </ViewerPanel>
        )
      )}
    </div>
  );
}

/** The shown viewer, as the tab panel the viewer tabs control when there are tabs (WAI-ARIA tabs pattern). */
function ViewerPanel({
  tabbed,
  id,
  children,
}: {
  tabbed: boolean;
  id: ViewerId;
  children: ReactNode;
}) {
  if (!tabbed) return children;
  return (
    <div role="tabpanel" id={VIEWER_PANEL_ID} aria-labelledby={viewerTabId(id)}>
      {children}
    </div>
  );
}

/** Each compared runtime's result for the line, in full; on the warning ground where they differ. */
function Runtimes({
  compared,
  entry,
}: {
  compared: TabComparison;
  entry: CompareLine | undefined;
}) {
  if (!entry) return null;
  return (
    <>
      {entry.differs && <p className={styles.differs}>{strings.compare.differsHere}</p>}
      <dl
        className={styles.compare}
        data-differs={entry.differs || undefined}
        aria-label={strings.compare.runtimesLabel}
      >
        {entry.cells.map((cell, i) => (
          <Fragment key={compared.runtimes[i].path}>
            <dt>{runtimeName(compared.runtimes[i])}</dt>
            <dd data-kind={cell?.kind ?? 'none'}>{cell?.text ?? strings.compare.nothing}</dd>
          </Fragment>
        ))}
      </dl>
      {/* The tree below is the tab's own runtime's value, the first in the list. */}
      <p className={styles.treeHead}>{runtimeName(compared.runtimes[0])}</p>
    </>
  );
}
