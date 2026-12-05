// listing.ts: turns a run recorded from the real engine into the rows the app shows.
//
// Why it exists: the landing page sets code listings with each line's result
// beside it (BUILD_BRIEF section 12: show the real product; ADR 0027). It uses
// the app's own run reducer, row builder and runtime comparison, so the page
// shows exactly what the app shows for the same run, never a retyped copy.
// Talks to: the app's recordings and its `state/run.ts`, `results/rows.ts` and
// `results/compare.ts`.

import recorded from '../../../desktop/src/ipc/fixtures/recordings.json';
import type { Recordings } from '../../../desktop/src/ipc/preview';
import { compareRuns } from '../../../desktop/src/results/compare';
import { type Row, shownText } from '../../../desktop/src/results/rows';
import { apply, begin, emptyTab, started, type TabRun } from '../../../desktop/src/state/run';

const recordings = recorded as Recordings;

/** One line of a listing, with what the app shows beside it. */
export interface ListingLine {
  /** 1-based line number. */
  number: number;
  /** The line's code. */
  code: string;
  /** What each runtime's results column shows on this line, in the order asked for. */
  results: (Pick<Row, 'kind' | 'text' | 'count'> | null)[];
  /** Whether the runtimes reported different things (always false for one runtime). */
  differs: boolean;
}

/** A runtime a run was recorded on, as the app names it. */
export interface RecordedRuntime {
  /** The runtime id, such as `node`. */
  id: string;
  /** Its display name, such as `Node.js`. */
  name: string;
  /** Its version, such as `26.9.0`. */
  version: string;
}

/**
 * The tab state the app reaches after replaying one recorded run.
 * @param name the snippet's name, such as `welcome`
 * @param runtime the runtime id, such as `node`
 */
function replay(name: string, runtime: string): TabRun {
  const run = recordings.runs.find((r) => r.name === name && r.runtime === runtime);
  if (!run) throw new Error(`No recording of "${name}" on ${runtime}. Run record_fixtures.`);
  const token = 1;
  return apply(started(begin(emptyTab(), token), token, run.start), token, run.events);
}

/**
 * The lines of a recorded snippet with each runtime's results, as the app's results column
 * (one runtime) or compare view (several) shows them.
 * @param name the snippet's name, such as `welcome`
 * @param runtimes runtime ids in column order; the first is the tab's own
 */
export function listing(name: string, runtimes: string[] = ['node']): ListingLine[] {
  const comparison = compareRuns(runtimes.map((id) => replay(name, id)));
  const code = recordings.runs.find((r) => r.name === name)?.code ?? '';
  return code
    .replace(/\n$/, '')
    .split('\n')
    .map((text, index) => {
      const line = comparison.lines.get(index + 1);
      return {
        number: index + 1,
        code: text,
        results: runtimes.map((_, column) => {
          const row = line?.cells[column] ?? null;
          return row && { kind: row.kind, text: shownText(row), count: row.count };
        }),
        differs: line?.differs ?? false,
      };
    });
}

/**
 * The runtime a run was recorded on, from the recording machine's runtime list.
 * @param id the runtime id, such as `node`
 */
export function recordedRuntime(id: string): RecordedRuntime {
  const found = recordings.runtimes.find((r) => r.id === id);
  if (!found?.version) throw new Error(`No recorded runtime "${id}".`);
  const { major, minor, patch } = found.version;
  return { id, name: found.name, version: `${major}.${minor}.${patch}` };
}
