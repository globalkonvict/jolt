// persist.ts: loads settings, the session and global variables at start, and
// saves each one shortly after it changes.
//
// Why it exists: the full session must come back after a restart, and settings
// must live in a readable file (BUILD_BRIEF sections 3.1 and 3.2, ADR 0021).
// Saves wait for a short pause, so typing does not write the disk on every
// keystroke, and a failed save shows a notice instead of losing work silently.
// Talks to: `ipc` (the files), `settings/file.ts`, `session.ts`, the controller's stores.

import { type EnvVars, formatDotenv, parseDotenv } from '../env/dotenv';
import type { Ipc } from '../ipc';
import { parseSettings, serializeSettings } from '../settings/file';
import type { Settings } from '../settings/registry';
import { strings } from '../strings';
import type { Controller } from './controller';
import { lostTabs, parseSession, type Session, serializeSession } from './session';

/** Saves wait this long after the last change. */
export const SAVE_AFTER_MS = 400;

/** The app files this module reads and writes. */
type AppFile = 'settings.json' | 'session.json' | 'env.json';

/** What was stored, ready to start the controller with. */
export interface Stored {
  /** The restored tabs, or null to start fresh. */
  session: Session | null;
  /** Every setting's value. */
  settings: Settings;
  /** Unknown keys in settings.json, written back unchanged. */
  extraSettings: Record<string, unknown>;
  /** Variables every tab gets. */
  globalEnv: EnvVars;
  /** Problems to tell the user about, or null. */
  notice: string | null;
  /** Files that exist but could not be read. They are never saved over, so nothing in them is lost. */
  unreadable: AppFile[];
}

/**
 * Reads the three app files. Never throws: a file that cannot be read (a
 * permission, a lock, text that is not UTF-8) starts with the defaults and is
 * listed in `unreadable`, with a notice, so autosave leaves it alone.
 * @param ipc the backend
 */
export async function loadStored(ipc: Ipc): Promise<Stored> {
  const unreadable: AppFile[] = [];
  const failures: string[] = [];
  const read = (name: AppFile) =>
    ipc.loadFile(name).catch((error: unknown) => {
      unreadable.push(name);
      failures.push(strings.settings.readFailed(name, String(error)));
      return null;
    });
  const [settingsText, sessionText, envText] = await Promise.all([
    read('settings.json'),
    read('session.json'),
    read('env.json'),
  ]);
  const loaded = parseSettings(settingsText);
  const settingsNotice = loaded.unreadable
    ? strings.settings.unreadable
    : loaded.invalid.length > 0
      ? strings.settings.invalid(loaded.invalid)
      : null;
  const session = parseSession(sessionText);
  // Autosave rewrites session.json soon after start; keep what could not be restored first.
  let sessionNotice: string | null = null;
  if (sessionText !== null && lostTabs(sessionText, session)) {
    const kept = await ipc.saveFile('session.unreadable.json', sessionText).then(
      () => true,
      () => false,
    );
    sessionNotice = kept ? strings.tabs.sessionKept : strings.tabs.sessionLost;
  }
  const notice = [...failures, settingsNotice, sessionNotice].filter(Boolean).join(' ') || null;
  return {
    session,
    settings: loaded.settings,
    extraSettings: loaded.extra,
    globalEnv: envText === null ? [] : parseDotenv(envText).vars,
    notice,
    unreadable,
  };
}

/**
 * Saves each file a short pause after the state it holds changes.
 * Returns a function that writes anything pending at once and stops saving.
 * @param ipc the backend
 * @param controller the stores to watch
 * @param extraSettings unknown settings.json keys to keep
 * @param unreadable files that could not be read at start, never written
 */
export function autosave(
  ipc: Ipc,
  controller: Controller,
  extraSettings: Record<string, unknown>,
  unreadable: readonly AppFile[] = [],
): () => void {
  const { app, settings } = controller;
  const pending = new Map<string, () => Promise<void>>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    clearTimeout(timer);
    const writes = [...pending.values()];
    pending.clear();
    for (const write of writes) {
      write().catch((error: unknown) =>
        app.update((s) => ({ ...s, notice: strings.settings.saveFailed(String(error)) })),
      );
    }
  };
  const queue = (name: AppFile, write: () => Promise<void>) => {
    if (unreadable.includes(name)) return;
    pending.set(name, write);
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_AFTER_MS);
  };
  // Remember what was last queued, so unrelated state changes (a notice, a run) write nothing.
  let last = { tabs: app.get().tabs, activeId: app.get().activeId, env: app.get().globalEnv };
  let lastSettings = settings.get();
  const stopApp = app.subscribe(() => {
    const { tabs, activeId, globalEnv } = app.get();
    if (tabs !== last.tabs || activeId !== last.activeId) {
      queue('session.json', () =>
        ipc.saveFile('session.json', serializeSession({ tabs, activeId })),
      );
    }
    if (globalEnv !== last.env) {
      queue('env.json', () => ipc.saveFile('env.json', `${formatDotenv(globalEnv)}\n`));
    }
    last = { tabs, activeId, env: globalEnv };
  });
  const stopSettings = settings.subscribe(() => {
    const current = settings.get();
    if (current === lastSettings) return;
    lastSettings = current;
    queue('settings.json', () =>
      ipc.saveFile('settings.json', serializeSettings(current, extraSettings)),
    );
  });
  return () => {
    stopApp();
    stopSettings();
    flush();
  };
}
