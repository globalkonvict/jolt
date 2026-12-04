// entry.ts: the text and tone of one console row.
//
// Why it exists: console rows come from console calls, raw output, exceptions
// and stop notices; this turns each into the text shown and a tone for colour,
// as a pure function the tests can check.
// Talks to: `run.ts` (entries) and `format.ts`.

import { formatArgs } from '../results/format';
import type { ConsoleEntry } from '../state/run';
import type { RunData } from '../state/run';
import { strings } from '../strings';

/** How a row is coloured. */
export type Tone = 'plain' | 'muted' | 'warning' | 'error';

/**
 * The text and tone of a console entry.
 * @param entry the entry
 * @param run the run it belongs to (for stop reasons)
 */
export function describeEntry(entry: ConsoleEntry, run: RunData): { text: string; tone: Tone } {
  switch (entry.method) {
    case 'error':
      if (entry.error)
        return { text: `${entry.error.name}: ${entry.error.message}`, tone: 'error' };
      return { text: formatArgs(entry.args), tone: 'error' };
    case 'warn':
      return { text: formatArgs(entry.args), tone: 'warning' };
    case 'debug':
      return { text: formatArgs(entry.args), tone: 'muted' };
    case 'stdout':
    case 'stderr':
      return {
        text: entry.text ?? formatArgs(entry.args),
        tone: entry.method === 'stderr' ? 'warning' : 'plain',
      };
    case 'stopped':
      return {
        text: run.stop ? strings.console.stopped(run.stop) : '',
        tone: run.stop?.kind === 'user' ? 'muted' : 'error',
      };
    default:
      return { text: formatArgs(entry.args), tone: 'plain' };
  }
}
