// TopStrip.tsx: the plum strip across the top of the window.
//
// Why it exists: the direction contract's first viewport (DESIGN.md): the
// tabs, the runtime with its version, live or manual mode, Run and Stop.
// Every control is a native element, so keyboard and screen readers work.
// Talks to: the controller.

import { ChevronDown, Play, Square } from 'lucide-react';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import { isRunning } from '../state/run';
import { runtimeOf } from '../state/session';
import { useStore } from '../state/store';
import { MOD_KEY, strings } from '../strings';
import { Tabs } from './Tabs';
import styles from './TopStrip.module.css';

/** Props for {@link TopStrip}. */
export interface TopStripProps {
  /** The active tab. */
  tab: Tab;
}

/** The top strip. */
export function TopStrip({ tab }: TopStripProps) {
  const controller = useController();
  const runtimes = useStore(controller.app, (s) => s.runtimes);
  const mode = useStore(controller.settings, (s) => s['run.mode']);
  const running = useStore(controller.runs, (all) => {
    const run = all[tab.id];
    return run ? isRunning(run) : false;
  });

  return (
    <header className={styles.strip}>
      {/* The window's one top-level heading, for screen readers that move by heading. */}
      <h1 className="visually-hidden">{strings.strip.heading(tab.filename)}</h1>
      <Tabs />
      <div className={styles.controls}>
        <label className={styles.field}>
          <span className="visually-hidden">{strings.strip.runtimeLabel}</span>
          <select
            className={styles.select}
            value={(runtimes && runtimeOf(runtimes, tab)?.path) ?? ''}
            disabled={!runtimes || runtimes.length === 0}
            onChange={(event) => controller.setRuntime(tab.id, event.target.value)}
          >
            {runtimes === null && <option value="">{strings.strip.scanning}</option>}
            {runtimes?.length === 0 && <option value="">{strings.strip.noRuntimes}</option>}
            {runtimes?.map((r) => {
              const version = `${r.version.major}.${r.version.minor}.${r.version.patch}`;
              const old = r.support.status === 'tooOld' ? r.support.minimum : null;
              return (
                <option key={r.path} value={r.path} disabled={old !== null}>
                  {r.name} {version}
                  {old && ` — ${strings.strip.tooOld(`${old.major}.${old.minor}`)}`}
                </option>
              );
            })}
          </select>
          <ChevronDown size={14} className={styles.arrow} aria-hidden="true" />
        </label>
        <fieldset className={styles.mode} title={strings.strip.modeHelp}>
          <legend className="visually-hidden">{strings.strip.modeLabel}</legend>
          {(['live', 'manual'] as const).map((value) => (
            <label key={value} className={styles.modeOption}>
              <input
                type="radio"
                name="run-mode"
                value={value}
                checked={mode === value}
                onChange={() => controller.setMode(value)}
              />
              <span>{value === 'live' ? strings.strip.live : strings.strip.manual}</span>
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          className={styles.run}
          title={strings.strip.runShortcut(MOD_KEY)}
          onClick={() => {
            // From Settings, Run goes back to the code, so the results it makes can be seen.
            controller.showScreen('workspace');
            controller.run(tab.id);
          }}
        >
          <Play size={14} aria-hidden="true" />
          {strings.strip.run}
        </button>
        <button
          type="button"
          className={styles.stop}
          title={strings.strip.stopShortcut(MOD_KEY)}
          disabled={!running}
          onClick={() => controller.stop(tab.id)}
        >
          <Square size={12} aria-hidden="true" />
          {strings.strip.stop}
        </button>
      </div>
    </header>
  );
}
