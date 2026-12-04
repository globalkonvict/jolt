// groups.ts: which console entries are visible, given which groups are open.
//
// Why it exists: `console.group` nests output (BUILD_BRIEF section 3.3). Each
// entry already carries its depth (`run.ts`); a group's entries are those that
// follow it with a greater depth. Pure, so the tests can check it.
// Talks to: `ConsolePanel` and `run.ts` (entries).

import type { ConsoleEntry } from '../state/run';

/** The deepest indent drawn; deeper groups line up with this one. */
export const MAX_INDENT = 8;

/** Whether `entry` opens a group. */
export const isGroup = (entry: ConsoleEntry): boolean =>
  entry.method === 'group' || entry.method === 'groupCollapsed';

/**
 * The entries to draw: those not inside a closed group, each with whether it is open if it is a group.
 * @param entries every entry of the run
 * @param flipped ids of groups the user toggled; a group is open unless it is
 *   `groupCollapsed`, and a toggle reverses that
 */
export function visibleEntries(
  entries: ConsoleEntry[],
  flipped: ReadonlySet<number>,
): { entry: ConsoleEntry; open: boolean }[] {
  const out: { entry: ConsoleEntry; open: boolean }[] = [];
  const parents: { depth: number; open: boolean }[] = [];
  for (const entry of entries) {
    while (parents.length > 0 && parents[parents.length - 1].depth >= entry.depth) parents.pop();
    if (parents.some((p) => !p.open)) continue;
    const open = (entry.method === 'group') !== flipped.has(entry.id);
    out.push({ entry, open });
    if (isGroup(entry)) parents.push({ depth: entry.depth, open });
  }
  return out;
}
