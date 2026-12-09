// storedFiles.ts: the file half of `Ipc`, kept in a browser `Storage`.
//
// Why it exists: the browser preview (`pnpm dev:web`) has no disk, but settings,
// the session, snippets and themes must still work there for design review and
// Playwright tests (BUILD_BRIEF section 4.3). `localStorage` stands in for the
// app's files; tests pass an in-memory `Storage`. Dialogs have nothing to show
// in a browser, so they answer as if cancelled.
// Talks to: a `Storage`. Used by `preview.ts` and `test/fakeIpc.ts`.

import type { Ipc } from './types';

/** The parts of `Ipc` this module provides. */
export type FileIpc = Pick<
  Ipc,
  | 'appPaths'
  | 'loadFile'
  | 'saveFile'
  | 'userThemes'
  | 'themeFont'
  | 'snippets'
  | 'saveSnippet'
  | 'removeSnippet'
  | 'importSnippet'
  | 'exportSnippet'
  | 'pickFolder'
  | 'pickEnvFile'
  | 'readEnvFile'
>;

/** Where the preview pretends the app keeps things. */
const PATHS = {
  data: '/preview/data',
  themes: '/preview/data/themes',
  snippets: '/preview/snippets',
};
const FILE = 'jolt-file:';
const SNIPPET = 'jolt-snippet:';

/**
 * Creates the file half of `Ipc` over `storage`.
 * @param storage `localStorage` in the preview, a fresh in-memory store in tests
 */
export function storedFiles(storage: Storage): FileIpc {
  const snippetKey = (folder: string, name: string) => `${SNIPPET}${folder}/${name}`;
  return {
    appPaths: async () => PATHS,
    loadFile: async (name) => storage.getItem(FILE + name),
    async saveFile(name, text) {
      storage.setItem(FILE + name, text);
    },
    userThemes: async () => [],
    async themeFont() {
      throw new Error('There are no theme folders in the browser preview.');
    },
    async snippets(folder) {
      const prefix = snippetKey(folder, '');
      const names: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix)) names.push(key.slice(prefix.length));
      }
      return names
        .sort()
        .map((name) => ({ name, text: storage.getItem(snippetKey(folder, name)) }));
    },
    async saveSnippet(folder, name, text) {
      storage.setItem(snippetKey(folder, name), text);
    },
    async removeSnippet(folder, name) {
      storage.removeItem(snippetKey(folder, name));
    },
    importSnippet: async () => null,
    exportSnippet: async () => false,
    pickFolder: async () => null,
    pickEnvFile: async () => null,
    async readEnvFile() {
      throw new Error('There are no files to read in the browser preview.');
    },
  };
}

/** A `Storage` that lives in memory, for tests. */
export function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
}
