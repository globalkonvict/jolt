// useComparison.ts: the runtimes a tab compares and how their results line up.
//
// Why it exists: the compare bar and the results column both need the same
// comparison (ADR 0024); one hook keeps them in step.
// Talks to: the controller's stores and `compare.ts`.

import type { Installed } from '@jolt/protocol/ipc';
import { useMemo } from 'react';
import { useController } from '../state/context';
import { comparedRuntimes, compareKey, type Tab } from '../state/session';
import { useStore } from '../state/store';
import { type Comparison, compareRuns } from './compare';

/** A comparing tab's runtimes, own first, and the comparison; null when not comparing. */
export interface TabComparison {
  /** The compared runtimes, the tab's own first. */
  runtimes: Installed[];
  /** How their latest results line up. */
  comparison: Comparison;
}

/**
 * The tab's comparison, or null when it runs on one runtime only (or there is no tab).
 * @param tab the tab
 */
export function useComparison(tab: Tab | undefined): TabComparison | null {
  const controller = useController();
  const detected = useStore(controller.app, (s) => s.runtimes);
  const runs = useStore(controller.runs, (all) => all);
  return useMemo(() => {
    if (!tab) return null;
    const runtimes = comparedRuntimes(detected, tab);
    if (runtimes.length < 2) return null;
    const keys = runtimes.map((r, i) => (i === 0 ? tab.id : compareKey(tab.id, r.path)));
    return { runtimes, comparison: compareRuns(keys.map((key) => runs[key])) };
  }, [detected, tab, runs]);
}
