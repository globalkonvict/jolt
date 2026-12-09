// types.ts: the one interface the frontend uses to reach the backend.
//
// Why it exists: BUILD_BRIEF section 4.3 requires that the UI talks to the
// backend only through one typed module, with two implementations: Tauri
// (the desktop app) and recorded fixtures (`pnpm dev:web` in a browser).
// Talks to: the generated types in `@jolt/protocol`. Implementations:
// `tauri.ts` and `preview.ts`; `index.ts` picks one.

import type { Event } from '@jolt/protocol';
import type {
  AppPaths,
  FormatOptions,
  Installed,
  InstalledPackage,
  PackageAction,
  PackageHit,
  Progress,
  ProjectRuntime,
  RunSpec,
  RunStart,
  Shell,
  Snippet,
  TerminalEvent,
  TerminalSpec,
  UserTheme,
} from '@jolt/protocol/ipc';

/** The app files the frontend may load and save (ADR 0021). */
export type AppFile = 'settings.json' | 'session.json' | 'env.json' | 'session.unreadable.json';

/** Everything the frontend can ask of the backend. Command reference: docs/reference/ipc.md. */
export interface Ipc {
  /** `desktop` in the Tauri app; `preview` in a browser, replaying recorded runs. */
  readonly kind: 'desktop' | 'preview';
  /**
   * Finds the installed runtimes: `pinned` paths first, then any Node.js the app
   * installed, then the rest. Slow: each one is started once to read its version.
   */
  runtimes(pinned: [string, string][]): Promise<Installed[]>;
  /**
   * Runs a tab's code. Every event of this run, and only of this run, goes to `onEvent`.
   * Rejects when the run could not start (for example, the runtime is gone).
   */
  run(spec: RunSpec, onEvent: (event: Event) => void): Promise<RunStart>;
  /** Stops the tab's run, if one is going. */
  stop(tab: string): Promise<void>;
  /** Asks for one more level of a truncated value; the reply is an `expanded` event. */
  expand(tab: string, runId: number, handle: number): Promise<void>;
  /** Stops the tab's run and its warm runner. */
  closeTab(tab: string): Promise<void>;
  /** Where the app keeps its data, user themes and (by default) snippets. */
  appPaths(): Promise<AppPaths>;
  /** Reads an app file; null if it was never saved. */
  loadFile(name: AppFile): Promise<string | null>;
  /** Replaces an app file, atomically. */
  saveFile(name: AppFile, text: string): Promise<void>;
  /** The theme files in the user's themes folder, and `theme.json` in its folders, unchecked. */
  userThemes(): Promise<UserTheme[]>;
  /** A font file from a theme folder: `path` is `<folder>/<file>` inside the themes folder. */
  themeFont(path: string): Promise<ArrayBuffer>;
  /** The snippets in `folder`, with their text. */
  snippets(folder: string): Promise<Snippet[]>;
  /** Saves a snippet; `name` is a plain file name such as `fetch.ts`. */
  saveSnippet(folder: string, name: string, text: string): Promise<void>;
  /** Deletes a snippet. */
  removeSnippet(folder: string, name: string): Promise<void>;
  /** Asks for a code file and copies it in; resolves to its name, or null when cancelled. */
  importSnippet(folder: string): Promise<string | null>;
  /** Asks where to save a copy of a snippet; resolves to false when cancelled. */
  exportSnippet(folder: string, name: string): Promise<boolean>;
  /** Asks for a folder, such as a project; null when cancelled. */
  pickFolder(): Promise<string | null>;
  /** Asks for a `.env` file; resolves to its path, or null when cancelled. */
  pickEnvFile(): Promise<string | null>;
  /** Reads a `.env` file chosen earlier. */
  readEnvFile(path: string): Promise<string>;
  /** The packages in the app's package folder. */
  packages(): Promise<InstalledPackage[]>;
  /**
   * Installs, updates or removes packages with the package manager of `runtime`,
   * or another one found. Rejects with the package manager's own message.
   */
  changePackages(
    action: PackageAction,
    names: string[],
    runScripts: boolean,
    runtime: string,
  ): Promise<void>;
  /**
   * Packages on the npm registry matching `query` (ADR 0030). Asks the network,
   * so call it only for what the user typed. Rejects with what to do next.
   */
  searchPackages(query: string): Promise<PackageHit[]>;
  /** Formats code, with the project's formatter when `folder` has one and `useProject` is on. */
  formatCode(
    code: string,
    filename: string,
    options: FormatOptions,
    folder: string | null,
    useProject: boolean,
  ): Promise<string>;
  /** Installs Node.js LTS for the app only; resolves to its executable's path. */
  installNode(onProgress: (progress: Progress) => void): Promise<string>;
  /** Cancels a running install. */
  cancelInstall(): Promise<void>;
  /** Deletes a Node.js the app installed. */
  removeManaged(path: string): Promise<void>;
  /**
   * What the project in `folder` asks for (`.nvmrc`, `engines`, …) and the newest
   * detected runtime that satisfies it; null when it asks for nothing.
   */
  projectRuntime(folder: string): Promise<[ProjectRuntime, Installed | null] | null>;
  /** Opens a runtime's install page in the browser; only the pages in `onboarding/links.ts`. */
  openLink(url: string): Promise<void>;
  /** The shells the terminal panel can start, the user's own first (ADR 0032). */
  terminalShells(): Promise<Shell[]>;
  /**
   * Starts a shell in a pseudo-terminal and resolves to its id. Everything it writes, and
   * its exit, goes to `onEvent`. Rejects with what to do next when the shell is not one of
   * `terminalShells()`, the folder is missing, or the shell cannot start.
   */
  terminalOpen(spec: TerminalSpec, onEvent: (event: TerminalEvent) => void): Promise<number>;
  /** Sends what the user typed or pasted to a terminal. */
  terminalWrite(id: number, data: string): Promise<void>;
  /** Tells a terminal its new size, in character cells. */
  terminalResize(id: number, cols: number, rows: number): Promise<void>;
  /** Ends a terminal's shell and everything it started; an unknown id is ignored. */
  terminalClose(id: number): Promise<void>;
}
