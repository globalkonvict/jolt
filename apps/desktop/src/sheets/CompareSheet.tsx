// CompareSheet.tsx: picks the runtimes a tab runs on side by side.
//
// Why it exists: runtime compare (BUILD_BRIEF section 3.3, ADR 0024). The
// tab's own runtime is always compared; up to two more can be ticked. Ticking
// none and confirming stops comparing.
// Talks to: the controller (`setCompare`, the detected runtimes).

import { useState } from 'react';
import { useController } from '../state/context';
import { MAX_COMPARED, runtimeName, runtimeOf, type Tab } from '../state/session';
import { useStore } from '../state/store';
import { plainTitle, strings } from '../strings';
import styles from './CompareSheet.module.css';
import { Sheet } from './Sheet';
import sheet from './Sheet.module.css';

/** The compare-runtimes sheet for `tab`. */
export function CompareSheet({ tab }: { tab: Tab }) {
  const controller = useController();
  const runtimes = useStore(controller.app, (s) => s.runtimes);
  const own = runtimeOf(runtimes, tab);
  const others = (runtimes ?? []).filter(
    (r) => r.support.status === 'supported' && r.path !== own?.path,
  );
  const [picked, setPicked] = useState(() => tab.compare.filter((p) => p !== own?.path));
  const full = picked.length >= MAX_COMPARED - 1;
  const stopping = picked.length === 0 && tab.compare.length > 0;

  return (
    <Sheet title={strings.commands['run.compare']}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          controller.setCompare(tab.id, picked);
          controller.openSheet(null);
        }}
      >
        <p className={styles.lead}>
          {others.length === 0 ? strings.compare.onlyOne : strings.compare.lead}
        </p>
        <fieldset className={styles.list}>
          <legend className="visually-hidden">{plainTitle(strings.commands['run.compare'])}</legend>
          {own && (
            <label className={styles.choice}>
              <input type="checkbox" checked disabled />
              <span>{strings.compare.own(runtimeName(own))}</span>
              <span className={styles.path} dir="ltr">
                {own.path}
              </span>
            </label>
          )}
          {others.map((runtime) => {
            const on = picked.includes(runtime.path);
            return (
              <label key={runtime.path} className={styles.choice}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && full}
                  onChange={() =>
                    setPicked((p) =>
                      on ? p.filter((path) => path !== runtime.path) : [...p, runtime.path],
                    )
                  }
                />
                <span>{runtimeName(runtime)}</span>
                <span className={styles.path} dir="ltr">
                  {runtime.path}
                </span>
              </label>
            );
          })}
        </fieldset>
        {full && others.length > picked.length && (
          <p className={styles.note}>{strings.compare.full}</p>
        )}
        <div className={sheet.actions}>
          <span className={sheet.spacer} />
          <button type="button" className={sheet.button} onClick={() => controller.openSheet(null)}>
            {strings.sheet.cancel}
          </button>
          <button
            type="submit"
            className={`${sheet.button} ${sheet.primary}`}
            disabled={picked.length === 0 && !stopping}
          >
            {stopping ? strings.compare.stop : strings.compare.start}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
