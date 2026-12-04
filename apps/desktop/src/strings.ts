// strings.ts: every piece of text the app shows.
//
// Why it exists: UI strings live in one module so the app can be translated
// later without hunting through components (BUILD_BRIEF section 9.2). There is
// deliberately no i18n framework yet. Tone: plain, brief, never cute; an error
// says what happened and what to do (Appendix C).
// Talks to: nothing. Every component imports from here.

import type { StopReason } from '@jolt/protocol';
import product from '../../../product.json';

/** The product name, from product.json (a rename is a one-file change). */
export const PRODUCT_NAME = product.name;

/** Text shown by the app, grouped by where it appears. */
export const strings = {
  strip: {
    run: 'Run',
    /** Run button tooltip, with the platform modifier key. */
    runShortcut: (mod: string) => `Run (${mod}+Enter)`,
    /** The window's hidden top-level heading. */
    heading: (title: string) => `${PRODUCT_NAME}: ${title}`,
    stop: 'Stop',
    /** Stop button tooltip, with the platform modifier key. */
    stopShortcut: (mod: string) => `Stop (${mod}+.)`,
    live: 'Live',
    manual: 'Manual',
    modeLabel: 'Run mode',
    modeHelp: 'Live runs your code shortly after you stop typing. Manual runs it on Run.',
    runtimeLabel: 'Runtime',
    noRuntimes: 'No runtime found',
    scanning: 'Finding runtimes…',
    /** Shown beside a runtime that is older than the supported minimum. */
    tooOld: (minimum: string) => `too old (needs ${minimum})`,
  },
  results: {
    label: 'Results',
    /** Count badge beside a line that produced several values. */
    more: (count: number) => `×${count}`,
    /** Tooltip of the count badge. */
    moreLabel: (count: number) => `${count} values from this line`,
    changed: 'changed since the last run',
    outdatedRow: 'from before your last edit',
    outdated: 'Results from before your last edit',
    /** A result's accessible name. */
    lineLabel: (line: number, text: string) => `Line ${line}: ${text}`,
    /** An error result's accessible name. */
    errorLabel: (line: number, text: string) => `Line ${line}, error: ${text}`,
  },
  panel: {
    console: 'Console',
    inspector: 'Inspector',
    expand: 'Show panel',
    collapse: 'Hide panel',
    emptyConsole:
      'Nothing logged yet. Output from console.log and friends appears here with its line.',
    emptyInspector:
      'Select a result to inspect it. Use the arrow keys in the results column, then Enter.',
    /** A console row's line-number button. */
    lineLink: (line: number) => `Go to line ${line}`,
  },
  inspector: {
    /** The inspector tree's accessible name. */
    tree: (line: number) => `Value from line ${line}`,
    /** Which of a loop line's values the inspector shows. */
    iteration: (n: number, total: number) => `Value ${n} of ${total}`,
    /** The inspector's label: which line it shows. */
    heading: (line: number) => `Line ${line}`,
    /** What wrote the inspected value, for console output. */
    logged: (method: string, count: number) =>
      count === 1 ? `console.${method}` : `console.${method}, ${count} arguments`,
    previous: 'Previous value',
    next: 'Next value',
    loading: 'Loading…',
    /** Last row of a container the runner cut short. */
    itemsLeftOut: (count: number) => `… ${count} more not shown`,
  },
  status: {
    idle: 'Ready',
    starting: 'Starting…',
    running: 'Running…',
    /** Status after a run ends. */
    finished: (ms: string) => `Finished in ${ms} ms`,
    syntaxError:
      'Syntax error, so nothing ran. The mistake is on the line marked in red or just before it.',
    /** Status in manual mode after the code changed: the results are from before the edit. */
    edited: (mod: string) => `Edited since the last run. Press Run (${mod}+Enter).`,
    /** Status after a run that threw an error nothing caught. */
    finishedWithError: (ms: string, line: number | null) =>
      line === null
        ? `Finished in ${ms} ms with an uncaught error. See the console.`
        : `Finished in ${ms} ms with an error at line ${line}.`,
    /** Status after a run stops early, with the reason and what to do. */
    stopped: (reason: StopReason) => stopText(reason),
    previewMode: 'Browser preview: replaying recorded runs',
    notRecorded:
      'This code has no recording, so browser preview cannot show its results. Open the desktop app to run it.',
    /** Status when a run could not start. */
    runFailed: (message: string) => `Could not run: ${message}`,
    noRuntime:
      'No JavaScript runtime found. Install Node.js 22.12 or newer, Bun 1.2 or newer, or Deno 2.0 or newer, then restart.',
  },
  editor: {
    label: 'Code editor',
    leaveHint: 'Tab indents. To leave the editor, press Escape, then Tab.',
    logpoint: 'Logpoint: reports this line without editing the code',
  },
  console: {
    /** Status after a run stops early, with the reason and what to do. */
    stopped: (reason: StopReason) => stopText(reason),
  },
} as const;

function stopText(reason: StopReason): string {
  switch (reason.kind) {
    case 'user':
      return 'Stopped.';
    case 'timeout':
      return `Stopped: still running after ${reason.limitMs} ms. Look for a loop that never ends or a promise that never settles.`;
    case 'flood':
      return `Stopped: the code wrote output faster than ${PRODUCT_NAME} can show it. Print less, or print less often.`;
    case 'crashed':
      return reason.exitCode === null
        ? 'The runtime exited unexpectedly.'
        : `The runtime exited unexpectedly with code ${reason.exitCode}.`;
  }
}

/** "Cmd" on macOS, "Ctrl" elsewhere, for shortcut hints. */
export const MOD_KEY = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '')
  ? 'Cmd'
  : 'Ctrl';
