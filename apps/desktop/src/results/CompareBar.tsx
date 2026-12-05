// CompareBar.tsx: the head of a side-by-side comparison, one line high.
//
// Why it exists: runtime compare (ADR 0024, M4 shape brief). It is two cells
// of the workspace grid, over the editor and over the results, so editor and
// results move down together and every result keeps its line's baseline.
// Over the editor: the label, how many lines differ, and Stop comparing. Over
// the results: one head per runtime, aligned with its column.
// Talks to: the controller (`setCompare`) and `useComparison`.

import { useController } from '../state/context';
import { runtimeName, type Tab } from '../state/session';
import { strings } from '../strings';
import styles from './CompareBar.module.css';
import type { TabComparison } from './useComparison';

/** Props for {@link CompareBar}. */
export interface CompareBarProps {
  /** The comparing tab. */
  tab: Tab;
  /** Its runtimes and comparison. */
  compared: TabComparison;
}

/** The compare bar's two cells. */
export function CompareBar({ tab, compared }: CompareBarProps) {
  const controller = useController();
  const { differing } = compared.comparison;
  return (
    <>
      <div className={styles.lead}>
        <span className={styles.label}>{strings.compare.bar}</span>
        <span className={styles.count} data-differs={differing ? true : undefined}>
          {differing === null ? strings.compare.waiting : strings.compare.differ(differing)}
        </span>
        <button
          type="button"
          className={styles.stop}
          onClick={() => controller.setCompare(tab.id, [])}
        >
          {strings.compare.stop}
        </button>
      </div>
      <div
        className={styles.heads}
        style={{ gridTemplateColumns: `repeat(${compared.runtimes.length}, minmax(0, 1fr))` }}
      >
        {compared.runtimes.map((runtime) => (
          <span key={runtime.path} className={styles.head} title={runtime.path}>
            <span className={styles.headText}>{runtimeName(runtime)}</span>
          </span>
        ))}
      </div>
    </>
  );
}
