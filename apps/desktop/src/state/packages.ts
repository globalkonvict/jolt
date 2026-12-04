// packages.ts: the app's package list, and installing or removing packages.
//
// Why it exists: the packages panel and the missing-package prompt share one
// list and one busy state, so only one change runs at a time and both show the
// same progress and errors (BUILD_BRIEF section 3.2, ADR 0020). After an
// install, the tab that asked runs again so its import resolves.
// Talks to: `ipc` (the package commands), the settings and app stores.

import type { InstalledPackage, PackageAction } from '@jolt/protocol/ipc';
import type { Ipc } from '../ipc';
import type { Settings } from '../settings/registry';
import { strings } from '../strings';
import { createStore, type Store } from './store';

/** The package list and what is happening to it. */
export interface PackagesState {
  /** Installed packages; null until first loaded. */
  list: InstalledPackage[] | null;
  /** What is running, such as "Installing zod…", or null. */
  busy: string | null;
  /** The last failure, in the package manager's own words, or null. */
  error: string | null;
}

/** Package actions for the panel and the prompt. */
export interface PackageActions {
  /** The list and its busy and error state. */
  state: Store<PackagesState>;
  /** Reloads the list. */
  refresh(): Promise<void>;
  /**
   * Installs, updates or removes packages, then runs `rerun` if it succeeded.
   * Resolves to whether it succeeded; failures are kept in `state.error`.
   */
  change(
    action: PackageAction,
    names: string[],
    runtime: string,
    rerun?: () => void,
  ): Promise<boolean>;
}

/**
 * Creates the package actions.
 * @param ipc the backend
 * @param settings for "Let packages run install scripts"
 */
export function createPackageActions(ipc: Ipc, settings: Store<Settings>): PackageActions {
  const state = createStore<PackagesState>({ list: null, busy: null, error: null });
  const refresh = async () => {
    const list = await ipc.packages().catch(() => []);
    state.update((s) => ({ ...s, list }));
  };
  return {
    state,
    refresh,
    async change(action, names, runtime, rerun) {
      if (names.length === 0 || state.get().busy !== null) return false;
      state.update((s) => ({ ...s, busy: strings.packages.busy(action, names), error: null }));
      try {
        await ipc.changePackages(action, names, settings.get()['packages.runScripts'], runtime);
        state.update((s) => ({ ...s, busy: null }));
        await refresh();
        rerun?.();
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        state.update((s) => ({ ...s, busy: null, error: message }));
        return false;
      }
    },
  };
}
