// previewTools.ts: stand-ins for packages, formatting and the Node.js install
// in the browser preview.
//
// Why it exists: the packages panel and onboarding must be designed, tested
// and screenshotted in a browser (BUILD_BRIEF section 4.3), where nothing can
// be installed. Packages are kept in `Storage`; the install plays its phases on
// timers. `?runtimes=none` in the address starts with no runtime found, so the
// onboarding screen shows. Formatting returns the code unchanged.
// Talks to: a `Storage`. Used by `preview.ts`.

import type { Installed, InstalledPackage, Progress } from '@jolt/protocol/ipc';
import type { Ipc } from './types';

/** The parts of `Ipc` this module provides. */
export type ToolIpc = Pick<
  Ipc,
  | 'runtimes'
  | 'packages'
  | 'changePackages'
  | 'formatCode'
  | 'installNode'
  | 'cancelInstall'
  | 'removeManaged'
  | 'projectRuntime'
  | 'openLink'
>;

const PACKAGES = 'jolt-packages';
/** Pretend archive size, about the size of a real one. */
const ARCHIVE_BYTES = 48_000_000;

/**
 * Creates the simulated tools.
 * @param recorded the runtimes the recordings were made with
 * @param storage where installed packages are kept
 * @param noRuntimes start as if nothing is installed
 * @param stepMs how long each simulated step takes
 */
export function previewTools(
  recorded: Installed[],
  storage: Storage,
  noRuntimes: boolean,
  stepMs = 120,
): ToolIpc {
  let installed = !noRuntimes;
  let cancel: (() => void) | null = null;
  const wait = () => new Promise((resolve) => setTimeout(resolve, stepMs));
  const read = (): InstalledPackage[] => JSON.parse(storage.getItem(PACKAGES) ?? '[]');
  const write = (list: InstalledPackage[]) => storage.setItem(PACKAGES, JSON.stringify(list));

  return {
    runtimes: async () => (installed ? recorded : []),
    packages: async () => read(),
    async changePackages(action, names) {
      await wait();
      const bare = (name: string) => name.replace(/(.)@.*$/, '$1');
      const rest = read().filter((p) => !names.some((n) => bare(n) === p.name));
      if (action === 'remove') return write(rest);
      const added = names.map((n) => ({ name: bare(n), wanted: '^1.0.0', version: '1.0.0' }));
      write([...rest, ...added].sort((a, b) => a.name.localeCompare(b.name)));
    },
    formatCode: async (code) => code,
    installNode(onProgress) {
      return new Promise<string>((resolve, reject) => {
        let cancelled = false;
        cancel = () => {
          cancelled = true;
          reject(new Error('Cancelled.'));
        };
        const steps: Progress[] = [
          { phase: 'checking' },
          ...Array.from({ length: 10 }, (_, i) => ({
            phase: 'downloading' as const,
            received: ((i + 1) * ARCHIVE_BYTES) / 10,
            total: ARCHIVE_BYTES,
          })),
          { phase: 'verifying' },
          { phase: 'unpacking' },
        ];
        (async () => {
          for (const step of steps) {
            if (cancelled) return;
            onProgress(step);
            await wait();
          }
          if (cancelled) return;
          installed = true;
          resolve('/preview/data/runtimes/node/bin/node');
        })();
      });
    },
    async cancelInstall() {
      cancel?.();
    },
    async removeManaged() {
      installed = false;
    },
    projectRuntime: async () => null,
    async openLink(url) {
      window.open(url, '_blank', 'noopener');
    },
  };
}
