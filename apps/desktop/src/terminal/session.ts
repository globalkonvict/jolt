// session.ts: one shell drawn by xterm.js: start, restart, input, output, size and looks.
//
// Why it exists: the terminal panel keeps one shell per window running while
// it is hidden, and the xterm.js wiring has rules of its own that are easier
// to read away from React. xterm.js and its CSS load here, on first use, so
// they stay out of the start-up bundle. Output from a shell that has been
// replaced is dropped, so a restart never shows the old shell's text.
// Settings apply to the running terminal at once; colours follow the theme.
// Talks to: `ipc` (terminalOpen and friends), the settings store, `theme.ts`.

import type { TerminalEvent } from '@jolt/protocol/ipc';
import type { Terminal } from '@xterm/xterm';
import type { Ipc } from '../ipc';
import type { Settings } from '../settings/registry';
import type { Store } from '../state/store';
import { strings } from '../strings';
import { readRootToken, rootThemeKind, terminalTheme } from './theme';

/** What the shell is doing, for the panel to say. */
export type TerminalStatus =
  | { kind: 'starting' }
  | { kind: 'running' }
  | { kind: 'ended'; code: number | null }
  | { kind: 'failed'; message: string };

/** A terminal drawn in the panel. */
export interface TerminalSession {
  /** Ends the running shell, if any, and starts `shell` (empty for the login shell) in `cwd`. */
  start(shell: string, cwd: string | null): void;
  /** Clears the scrollback, keeping the line the shell is on. */
  clear(): void;
  /** Gives the terminal the keyboard. */
  focus(): void;
  /** Ends the shell and removes the terminal. */
  dispose(): void;
}

/** What the session tells the panel. */
export interface SessionEvents {
  /** The shell's status changed. */
  onStatus(status: TerminalStatus): void;
  /** Enter was pressed while no shell runs: the panel starts one again. */
  onRestart(): void;
}

/** The terminal settings in xterm.js's terms; they apply live. */
function optionsOf(s: Settings) {
  return {
    fontSize: s['terminal.fontSize'],
    // `settings/file.ts` only lets through the values the registry lists.
    cursorStyle: s['terminal.cursorStyle'] as 'block' | 'bar' | 'underline',
    cursorBlink: s['terminal.cursorBlink'],
    scrollback: s['terminal.scrollback'],
    screenReaderMode: s['terminal.screenReader'],
  };
}

/** Resolves once `host` has a size: xterm.js measures its character cells when it opens. */
function sized(host: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const observer = new ResizeObserver(() => {
      if (host.clientWidth === 0 || host.clientHeight === 0) return;
      observer.disconnect();
      // Outside the observer's callback, so drawing the terminal cannot start a resize loop.
      requestAnimationFrame(() => resolve());
    });
    observer.observe(host);
  });
}

/**
 * Keeps the terminal's size, colours, font and settings in step; returns a function that stops.
 * @param term the terminal
 * @param host the element it is drawn in
 * @param refit fits it to its host, when the host is shown
 * @param settings the terminal settings
 */
function follow(term: Terminal, host: HTMLElement, refit: () => void, settings: Store<Settings>) {
  const restyle = () => {
    term.options.theme = terminalTheme(readRootToken, rootThemeKind());
    term.options.fontFamily = readRootToken('--font-code');
    refit();
  };
  restyle();
  // A frame later: fitting changes the layout the observer is reporting, which would loop.
  const resizes = new ResizeObserver(() => requestAnimationFrame(refit));
  resizes.observe(host);
  // The theme, a theme preview, the system's scheme and the code font all land on the root.
  const themes = new MutationObserver(restyle);
  themes.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style', 'data-theme'],
  });
  const unsubscribe = settings.subscribe(() => {
    Object.assign(term.options, optionsOf(settings.get()));
    refit();
  });
  return () => {
    resizes.disconnect();
    themes.disconnect();
    unsubscribe();
  };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
// A write or resize can race the shell's exit; the exit event already says what happened.
const ignore = () => {};

// Longer than the 50-line guide (AGENTS.md), on purpose: the input, resize and start
// handlers share the running shell's id and generation, and splitting them would pass
// that state between functions for no gain. Sizes and looks are in `follow` above.
/**
 * Loads xterm.js and draws a terminal in `host`. No shell runs until `start`.
 * @param host the element to draw in
 * @param ipc starts and talks to shells
 * @param settings the terminal settings, applied as they change
 * @param events status changes and restart requests
 */
export async function openTerminal(
  host: HTMLElement,
  ipc: Ipc,
  settings: Store<Settings>,
  events: SessionEvents,
): Promise<TerminalSession> {
  const [{ Terminal }, { FitAddon }] = await Promise.all([
    import('@xterm/xterm'),
    import('@xterm/addon-fit'),
    import('@xterm/xterm/css/xterm.css'),
  ]);
  await sized(host);
  Terminal.strings.promptLabel = strings.terminal.inputLabel;
  const term: Terminal = new Terminal(optionsOf(settings.get()));
  const fit = new FitAddon();
  term.loadAddon(fit);
  term.open(host);
  const stopFollowing = follow(
    term,
    host,
    // Hidden (another panel tab, or collapsed): keep the size the shell has.
    () => host.clientWidth > 0 && host.clientHeight > 0 && fit.fit(),
    settings,
  );

  let id: number | null = null;
  let generation = 0;
  let status: TerminalStatus = { kind: 'starting' };
  const setStatus = (next: TerminalStatus) => {
    status = next;
    events.onStatus(next);
  };
  term.onData((data) => {
    if (id !== null) ipc.terminalWrite(id, data).catch(ignore);
    else if (data === '\r' && (status.kind === 'ended' || status.kind === 'failed')) {
      events.onRestart();
    }
  });
  term.onResize(({ cols, rows }) => {
    if (id !== null) ipc.terminalResize(id, cols, rows).catch(ignore);
  });

  const start = (shell: string, cwd: string | null) => {
    const mine = ++generation;
    if (id !== null) ipc.terminalClose(id).catch(ignore);
    id = null;
    let ended = false;
    term.reset();
    setStatus({ kind: 'starting' });
    const spec = { shell, cwd, cols: term.cols, rows: term.rows };
    const onEvent = (event: TerminalEvent) => {
      // Output from a shell that has since been replaced must never show.
      if (mine !== generation) return;
      if (event.kind === 'output') {
        term.write(event.data);
        return;
      }
      // The backend keeps an exited session (and, on Windows, its reader) until it is closed.
      ended = true;
      if (id !== null) ipc.terminalClose(id).catch(ignore);
      id = null;
      setStatus({ kind: 'ended', code: event.code });
    };
    ipc.terminalOpen(spec, onEvent).then(
      (opened) => {
        // Replaced, or exited before its id arrived: close it now.
        if (mine !== generation || ended) {
          ipc.terminalClose(opened).catch(ignore);
          return;
        }
        id = opened;
        setStatus({ kind: 'running' });
        // The panel may have changed size while the shell started.
        if (term.cols !== spec.cols || term.rows !== spec.rows) {
          ipc.terminalResize(opened, term.cols, term.rows).catch(ignore);
        }
      },
      (error) => {
        if (mine === generation) setStatus({ kind: 'failed', message: messageOf(error) });
      },
    );
  };

  return {
    start,
    clear: () => term.clear(),
    focus: () => term.focus(),
    dispose() {
      generation++;
      if (id !== null) ipc.terminalClose(id).catch(ignore);
      id = null;
      stopFollowing();
      term.dispose();
    },
  };
}
