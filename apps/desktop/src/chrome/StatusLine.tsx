// StatusLine.tsx: one line at the bottom saying what the run is doing.
//
// Why it exists: the shape brief's states (running, finished with its time,
// finished with an error, stopped and why, syntax error, edited since the last
// run in manual mode, no runtime, browser preview) are said here in plain
// words, beside the tab's project folder, runtime and mode, and announced
// to screen readers through a polite live region. It ends with a button that
// opens the command palette and shows its shortcut, so a mouse user finds
// the palette and learns the key.
// Talks to: the controller, the command registry (the palette's shortcuts).

import { FolderOpen } from 'lucide-react';
import { label } from '../commands/keys';
import { keysOf } from '../commands/useCommands';
import { DENO_PERMISSIONS, type Settings } from '../settings/registry';
import { useController } from '../state/context';
import type { Tab } from '../state/controller';
import type { TabRun } from '../state/run';
import { comparedRuntimes, runtimeName, runtimeOf } from '../state/session';
import { useStore } from '../state/store';
import { MOD_KEY, strings } from '../strings';
import styles from './StatusLine.module.css';

/** Props for {@link StatusLine}. */
export interface StatusLineProps {
  /** The active tab. */
  tab: Tab;
}

/** The status text for a tab's runs, and whether it reports a failure. */
function statusOf(
  run: TabRun | undefined,
  mode: Settings['run.mode'],
): { text: string; error: boolean } {
  // A syntax error has no run behind it, so it is checked before the run is.
  if (run && run.problems.length > 0) return { text: strings.status.syntaxError, error: true };
  const current = run?.pending ?? run?.shown;
  if (!run || !current) return { text: strings.status.idle, error: false };
  if (run.stale && mode === 'manual' && !run.pending) {
    return { text: strings.status.edited(MOD_KEY), error: false };
  }
  if (current.status === 'starting') return { text: strings.status.starting, error: false };
  if (current.status === 'running') return { text: strings.status.running, error: false };
  if (current.status === 'stopped' && current.stop) {
    return { text: strings.status.stopped(current.stop), error: current.stop.kind !== 'user' };
  }
  const ms = (current.durationMs ?? 0).toFixed(1);
  const failed = current.console.some((e) => e.error !== null);
  if (!failed) return { text: strings.status.finished(ms), error: false };
  const firstLine = [...current.errors.keys()].sort((a, b) => a - b)[0] ?? null;
  return { text: strings.status.finishedWithError(ms, firstLine), error: true };
}

/** The status line. */
export function StatusLine({ tab }: StatusLineProps) {
  const controller = useController();
  const notice = useStore(controller.app, (s) => s.notice);
  const info = useStore(controller.app, (s) => s.info);
  const hint = useStore(controller.app, (s) => s.hint);
  const kind = useStore(controller.app, (s) => s.ipcKind);
  const mode = useStore(controller.settings, (s) => s['run.mode']);
  const runtime = useStore(controller.app, (s) => runtimeOf(s.runtimes, tab));
  const run = useStore(controller.runs, (all) => all[tab.id]);
  const status = statusOf(run, mode);
  const deno = useStore(controller.app, (s) =>
    comparedRuntimes(s.runtimes, tab).some((r) => r.id === 'deno'),
  );
  const values = useStore(controller.settings, (s) => s);
  const off = deno ? DENO_PERMISSIONS.filter((id) => !values[id]) : [];
  const limitedTitle = strings.status.limitedTitle(
    off.map((id) => strings.settings.items[id].label.replace(/^Deno may /, '')),
  );

  return (
    <footer className={styles.status}>
      <span
        className={styles.main}
        role="status"
        // A hint or an info line replaces the run's status, and so does its tone.
        data-tone={notice || (!hint && !info && status.error) ? 'error' : 'plain'}
      >
        {notice ?? hint ?? info ?? status.text}
      </span>
      {kind === 'preview' && <span className={styles.item}>{strings.status.previewMode}</span>}
      {tab.folder && (
        // In an item, so it gets the same "·" separator as its neighbours.
        <span className={styles.item}>
          <button
            type="button"
            className={styles.itemButton}
            aria-label={strings.status.folderLabel(folderName(tab.folder))}
            title={strings.status.folderTitle(tab.folder)}
            onClick={() => void controller.openFolder(tab.id)}
          >
            <FolderOpen size={12} aria-hidden="true" />
            {folderName(tab.folder)}
          </button>
        </span>
      )}
      {runtime && <span className={styles.item}>{runtimeName(runtime)}</span>}
      {off.length > 0 && (
        <span className={styles.item}>
          <button
            type="button"
            className={`${styles.itemButton} ${styles.words}`}
            // The visible words first, so speech matches the screen (WCAG 2.5.3).
            aria-label={`${strings.status.limited}. ${limitedTitle}`}
            title={limitedTitle}
            onClick={() => controller.showScreen('settings', 'deno')}
          >
            {strings.status.limited}
          </button>
        </span>
      )}
      <span className={styles.item}>
        {mode === 'live' ? strings.strip.live : strings.strip.manual}
      </span>
      <span className={styles.item}>
        <button
          type="button"
          className={`${styles.itemButton} ${styles.words}`}
          title={strings.palette.buttonTitle(paletteKeys.join(', '))}
          onClick={() => controller.openSheet('palette')}
        >
          {strings.palette.button}
          <kbd className={styles.shortcut}>{paletteKeys[0]}</kbd>
        </button>
      </span>
    </footer>
  );
}

/** The palette's shortcuts as this computer shows them, such as `⇧⌘P`. */
const paletteKeys = keysOf('view.palette').map((key) => label(key));

/** The last part of a folder path, as shown in the status line. */
function folderName(folder: string): string {
  return folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder;
}
