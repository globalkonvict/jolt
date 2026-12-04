// session.ts: reads and writes session.json, the open tabs restored on restart.
//
// Why it exists: BUILD_BRIEF section 3.1 requires the full session back after a
// restart. The file is hand-editable (ADR 0021), so loading checks every tab
// and drops broken ones instead of failing; with nothing usable left, the app
// starts fresh. Also names new tabs.
// Talks to: nothing. Used by `persist.ts` and the controller.

import type { Installed } from '@jolt/protocol/ipc';
import type { EnvVars } from '../env/dotenv';

/** One editor tab. */
export interface Tab {
  /** Stable id, also the backend's tab id. */
  id: string;
  /** Name shown in the tab strip and in stacks; its extension picks TypeScript or JavaScript. */
  filename: string;
  /** The code. */
  code: string;
  /** Chosen runtime id, or null until runtimes are known. */
  runtimeId: string | null;
  /** The chosen install of that runtime, or null for the first one found. */
  runtimePath: string | null;
  /** 1-based lines with a logpoint. */
  logpoints: number[];
  /** Project folder the code runs in (project mode), or null for the home folder. */
  folder: string | null;
  /** The tab's own environment variables. */
  env: EnvVars;
  /** A `.env` file read before each run, or null. */
  envFile: string | null;
  /**
   * Other runtimes, by path, this tab also runs on, side by side (ADR 0024):
   * empty, or one or two paths.
   */
  compare: string[];
}

/** Most runtimes a tab compares, its own included (BUILD_BRIEF section 3.3: two or three). */
export const MAX_COMPARED = 3;

/** The tabs and which one is on screen. */
export interface Session {
  /** Open tabs, in strip order. */
  tabs: Tab[];
  /** The tab on screen. */
  activeId: string;
}

/** File name extensions a tab may have. */
export const CODE_EXTENSION = /\.(ts|tsx|mts|js|jsx|mjs)$/;

/**
 * A new, empty tab.
 * @param id its id
 * @param filename its name
 * @param code starting code
 */
export function newTab(id: string, filename: string, code = ''): Tab {
  return {
    id,
    filename,
    code,
    runtimeId: null,
    runtimePath: null,
    logpoints: [],
    folder: null,
    env: [],
    envFile: null,
    compare: [],
  };
}

/**
 * The first free name of the form `scratch.ts`, `scratch-2.ts`, ….
 * @param taken names already in use
 */
export function freeName(taken: readonly string[], base = 'scratch', extension = 'ts'): string {
  for (let n = 1; ; n++) {
    const name = n === 1 ? `${base}.${extension}` : `${base}-${n}.${extension}`;
    if (!taken.includes(name)) return name;
  }
}

/**
 * Whether restoring dropped something: text that is not JSON, or tabs that were skipped.
 * @param text session.json's text, or null when it does not exist
 * @param session what {@link parseSession} made of it
 */
export function lostTabs(text: string | null, session: Session | null): boolean {
  if (text === null || text.trim() === '') return false;
  try {
    const stored = JSON.parse(text) as { tabs?: unknown } | null;
    return !Array.isArray(stored?.tabs) || stored.tabs.length !== (session?.tabs.length ?? 0);
  } catch {
    return true;
  }
}

/**
 * Reads session.json text; null when it is missing or holds no usable tab.
 * @param text the file's text, or null when it does not exist yet
 */
export function parseSession(text: string | null): Session | null {
  let stored: unknown;
  try {
    stored = text === null ? null : JSON.parse(text);
  } catch {
    return null;
  }
  const record = stored as { tabs?: unknown; activeId?: unknown } | null;
  const tabs = Array.isArray(record?.tabs) ? record.tabs.flatMap(readTab) : [];
  const ids = new Set<string>();
  const unique = tabs.filter((t) => !ids.has(t.id) && ids.add(t.id));
  if (unique.length === 0) return null;
  const activeId = unique.some((t) => t.id === record?.activeId)
    ? (record?.activeId as string)
    : unique[0].id;
  return { tabs: unique, activeId };
}

/** One stored tab, or nothing when a required field is missing or wrong. */
function readTab(value: unknown): Tab[] {
  const t = value as Partial<Record<keyof Tab, unknown>>;
  const isString = (v: unknown): v is string => typeof v === 'string';
  if (!t || !isString(t.id) || !isString(t.code) || !isString(t.filename)) return [];
  if (!CODE_EXTENSION.test(t.filename)) return [];
  return [
    {
      id: t.id,
      filename: t.filename,
      code: t.code,
      runtimeId: isString(t.runtimeId) ? t.runtimeId : null,
      runtimePath: isString(t.runtimePath) ? t.runtimePath : null,
      logpoints: Array.isArray(t.logpoints) ? t.logpoints.filter(Number.isInteger) : [],
      folder: isString(t.folder) ? t.folder : null,
      env: Array.isArray(t.env)
        ? t.env.filter(
            (p): p is [string, string] => Array.isArray(p) && p.length === 2 && p.every(isString),
          )
        : [],
      envFile: isString(t.envFile) ? t.envFile : null,
      compare: Array.isArray(t.compare)
        ? t.compare.filter(isString).slice(0, MAX_COMPARED - 1)
        : [],
    },
  ];
}

/**
 * The session.json text for `session`.
 * @param session the tabs and the active one
 */
export function serializeSession(session: Session): string {
  return `${JSON.stringify({ activeId: session.activeId, tabs: session.tabs }, null, 2)}\n`;
}

/**
 * The backend key of a tab's run on a compared runtime. Its own run keeps the tab id.
 * @param tabId the tab
 * @param runtimePath the compared runtime's executable
 */
export function compareKey(tabId: string, runtimePath: string): string {
  return `${tabId}@${runtimePath}`;
}

/**
 * The backend key of a tab's benchmark run (ADR 0025), apart from its own run.
 * @param tabId the tab
 */
export function benchKey(tabId: string): string {
  return `${tabId}#bench`;
}

/**
 * The runtimes a comparing tab runs on, its own first; only its own when it is
 * not comparing. Compared runtimes that are no longer supported are left out.
 * @param runtimes what detection found, or null while scanning
 * @param tab the tab
 */
export function comparedRuntimes(runtimes: Installed[] | null, tab: Tab): Installed[] {
  const own = runtimeOf(runtimes, tab);
  if (!own) return [];
  const others = tab.compare.flatMap((path) => {
    const found = runtimes?.find((r) => r.path === path && r.support.status === 'supported');
    return found && found.path !== own.path ? [found] : [];
  });
  return [own, ...others];
}

/**
 * A runtime's name and version as shown everywhere, such as `Node.js 26.9.0`.
 * @param runtime a detected runtime
 */
export function runtimeName(runtime: Installed): string {
  const { major, minor, patch } = runtime.version;
  return `${runtime.name} ${major}.${minor}.${patch}`;
}

/**
 * The supported runtime a tab runs on: its chosen install, else the first of its kind.
 * @param runtimes what detection found, or null while scanning
 * @param tab the tab
 */
export function runtimeOf(runtimes: Installed[] | null, tab: Tab): Installed | undefined {
  const supported = runtimes?.filter((r) => r.support.status === 'supported') ?? [];
  return (
    supported.find((r) => r.path === tab.runtimePath) ??
    supported.find((r) => r.id === tab.runtimeId)
  );
}
