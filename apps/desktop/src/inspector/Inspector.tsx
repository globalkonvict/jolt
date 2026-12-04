// Inspector.tsx: the selected result, as a tree, with a stepper through loop values.
//
// Why it exists: the results column shows one line per value; the inspector
// shows all of a value (BUILD_BRIEF section 3.1), fetching truncated parts on
// demand. A line that reported several values (a loop) can be stepped through.
// Talks to: the controller (selection, expand) and `ValueTree`.

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './Inspector.module.css';
import { ValueTree } from './ValueTree';

/** The inspector panel's content. */
export function Inspector() {
  const controller = useController();
  const selection = useStore(controller.app, (s) => s.selection);
  const run = useStore(controller.runs, (all) => (selection ? all[selection.tab] : undefined));
  const shown = run?.shown;
  const entry = selection ? shown?.values.get(selection.line) : undefined;
  const error = selection ? shown?.errors.get(selection.line) : undefined;
  const values = entry?.values ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const index = picked !== null && picked < values.length ? picked : values.length - 1;

  if (!selection || !shown || (!entry && !error)) {
    return <p className={styles.empty}>{strings.panel.emptyInspector}</p>;
  }
  const value = error ? ({ kind: 'error', error } as const) : values[index];
  return (
    <div className={styles.inspector}>
      {!error && values.length > 1 && (
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles.step}
            aria-label={strings.inspector.previous}
            disabled={index === 0}
            onClick={() => setPicked(index - 1)}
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
            onClick={() => setPicked(index + 1)}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      <ValueTree
        key={`${selection.tab}:${selection.line}:${index}:${shown.token}`}
        value={value}
        expanded={shown.expanded}
        onFetch={(handle) => controller.expand(selection.tab, handle)}
        label={strings.inspector.tree(selection.line)}
      />
    </div>
  );
}
