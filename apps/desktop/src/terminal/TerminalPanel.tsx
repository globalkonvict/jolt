// TerminalPanel.tsx: the bottom panel's Terminal tab: a toolbar over one shell.
//
// Why it exists: a scratchpad often needs a shell beside it (to install a tool,
// run the file, check a version). One shell per window starts the first time
// the tab is shown and keeps running, with its scrollback, while the panel
// shows another tab or is collapsed: the panel only hides it. The toolbar picks
// the shell, restarts it and clears it, and says how to leave by keyboard,
// since the shell keeps Tab and Escape (WCAG 2.1.2).
// Talks to: `session.ts` (xterm.js and the shell), the settings, `shells.ts`.

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { label } from '../commands/keys';
import { useController } from '../state/context';
import { strings } from '../strings';
import { TERMINAL_HOST_ID, TERMINAL_KEY, TERMINAL_PANEL_ID } from './keyboard';
import {
  openTerminal,
  type SessionEvents,
  type TerminalSession,
  type TerminalStatus,
} from './session';
import { shellOptions, useShells } from './shells';
import styles from './Terminal.module.css';

/** Props for {@link TerminalPanel}. */
export interface TerminalPanelProps {
  /** Whether the Terminal tab is on screen; hidden, the shell keeps running. */
  shown: boolean;
  /** The active tab's project folder, where a new shell starts when the setting says so. */
  folder: string | null;
}

/** What the panel says about the shell, or nothing while it runs. */
function statusText(status: TerminalStatus): string {
  if (status.kind === 'ended') return strings.terminal.ended(status.code);
  if (status.kind === 'failed') return strings.terminal.failed(status.message);
  return '';
}

/** The Terminal tab's panel. Mount it once, when the tab is first shown. */
export function TerminalPanel({ shown, folder }: TerminalPanelProps) {
  const controller = useController();
  const host = useRef<HTMLDivElement>(null);
  const session = useRef<TerminalSession | null>(null);
  const [status, setStatus] = useState<TerminalStatus>({ kind: 'starting' });
  const [shell, setShell] = useState(() => controller.settings.get()['terminal.shell']);
  // Read when a shell starts, so a later tab switch does not move a running shell.
  const place = useRef(folder);
  place.current = folder;

  const start = useCallback(
    (path: string) => {
      setShell(path);
      const cwd = controller.settings.get()['terminal.cwd'] === 'folder' ? place.current : null;
      session.current?.start(path, cwd);
    },
    [controller],
  );
  // Restart, and Enter after the shell ended, start the shell the setting names now.
  const restart = useCallback(
    () => start(controller.settings.get()['terminal.shell']),
    [controller, start],
  );

  useOpenTerminal(host, session, { onStatus: setStatus, onRestart: restart });

  return (
    <div
      id={TERMINAL_PANEL_ID}
      role="tabpanel"
      aria-labelledby="tab-terminal"
      className={styles.panel}
      hidden={!shown}
    >
      <Toolbar
        shell={shell}
        onShell={(path) => {
          // An explicit choice: it is kept as the setting and replaces the running shell.
          controller.setSetting('terminal.shell', path);
          start(path);
        }}
        onRestart={() => {
          restart();
          session.current?.focus();
        }}
        onClear={() => {
          session.current?.clear();
          session.current?.focus();
        }}
      />
      <p role="status" className={styles.status} data-tone={status.kind}>
        {statusText(status)}
      </p>
      <div
        ref={host}
        id={TERMINAL_HOST_ID}
        className={styles.host}
        // Focusable from script only: the toggle parks the keyboard here while xterm.js loads.
        tabIndex={-1}
      />
    </div>
  );
}

/**
 * Draws the terminal in `host` once and starts the shell; ends both when the panel goes.
 * @param host the element to draw in
 * @param session set to the terminal once xterm.js has loaded
 * @param events status changes, and Enter after the shell ended
 */
function useOpenTerminal(
  host: RefObject<HTMLDivElement | null>,
  session: RefObject<TerminalSession | null>,
  events: SessionEvents,
) {
  const controller = useController();
  const { onStatus, onRestart } = events;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let closed = false;
    let opened: TerminalSession | null = null;
    openTerminal(el, controller.ipc, controller.settings, { onStatus, onRestart }).then(
      (made) => {
        if (closed) return made.dispose();
        opened = made;
        session.current = made;
        onRestart();
        // The toggle put the keyboard on the host while xterm.js loaded.
        if (document.activeElement === el) made.focus();
      },
      (error: unknown) => onStatus({ kind: 'failed', message: String(error) }),
    );
    return () => {
      closed = true;
      opened?.dispose();
      session.current = null;
    };
  }, [controller, host, session, onStatus, onRestart]);
}

/** The shell select, Restart, Clear, and the way out by keyboard. */
function Toolbar({
  shell,
  onShell,
  onRestart,
  onClear,
}: {
  shell: string;
  onShell(path: string): void;
  onRestart(): void;
  onClear(): void;
}) {
  const shells = useShells();
  return (
    <div className={styles.toolbar}>
      <label className={styles.label} htmlFor="terminal-shell">
        {strings.terminal.shell}
      </label>
      <select
        id="terminal-shell"
        className={styles.select}
        value={shell}
        onChange={(event) => onShell(event.target.value)}
      >
        {shellOptions(shells, shell).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <button type="button" className={styles.button} onClick={onRestart}>
        {strings.terminal.restart}
      </button>
      <button type="button" className={styles.button} onClick={onClear}>
        {strings.terminal.clear}
      </button>
      <span className={styles.hint}>{strings.terminal.leaveHint(label(TERMINAL_KEY))}</span>
    </div>
  );
}
