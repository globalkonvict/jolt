// StatusLine.tsx: one line at the bottom saying what the run is doing.
//
// Why it exists: the shape brief's states (running, finished with its time,
// stopped and why, syntax error, no runtime, browser preview) are said here in
// plain words, and announced to screen readers through a polite live region.
// Talks to: the controller.

import type { Tab } from '../state/controller';
import { useController } from '../state/context';
import { useStore } from '../state/store';
import { strings } from '../strings';
import styles from './StatusLine.module.css';

/** Props for {@link StatusLine}. */
export interface StatusLineProps {
  /** The active tab. */
  tab: Tab;
}

/** The status line. */
export function StatusLine({ tab }: StatusLineProps) {
  const controller = useController();
  const notice = useStore(controller.app, (s) => s.notice);
  const kind = useStore(controller.app, (s) => s.ipcKind);
  const mode = useStore(controller.app, (s) => s.mode);
  const runtime = useStore(controller.app, (s) => s.runtimes?.find((r) => r.id === tab.runtimeId));
  const run = useStore(controller.runs, (all) => all[tab.id]);

  let status: string = strings.status.idle;
  let tone = 'plain';
  const current = run?.pending ?? run?.shown;
  if (run && run.problems.length > 0) {
    status = strings.status.syntaxError;
    tone = 'error';
  } else if (current?.status === 'starting') status = strings.status.starting;
  else if (current?.status === 'running') status = strings.status.running;
  else if (current?.status === 'stopped' && current.stop) {
    status = strings.status.stopped(current.stop);
    tone = current.stop.kind === 'user' ? 'plain' : 'error';
  } else if (current?.status === 'finished' && current.durationMs !== null) {
    status = strings.status.finished(current.durationMs.toFixed(1));
  }

  return (
    <footer className={styles.status}>
      <span className={styles.main} role="status" data-tone={notice ? 'error' : tone}>
        {notice ?? status}
      </span>
      {kind === 'preview' && <span className={styles.item}>{strings.status.previewMode}</span>}
      {runtime && (
        <span className={styles.item}>
          {runtime.name} {runtime.version.major}.{runtime.version.minor}.{runtime.version.patch}
        </span>
      )}
      <span className={styles.item}>
        {mode === 'live' ? strings.strip.live : strings.strip.manual}
      </span>
    </footer>
  );
}
