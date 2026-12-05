// measure.ts: timings for `scripts/measure`, taken inside the real window (ADR 0028).
//
// Why it exists: start-up and keystroke-to-result latency can only be timed
// where a person sees them, in the release app with a real runtime. This module
// is loaded only when the app was started with `JOLT_MEASURE=<folder>`, a fresh
// data folder, so the window opens on the welcome snippet. It reports times as
// epoch milliseconds, which the script compares with its own clock at launch.
// Talks to: the Rust commands `measure_report` (`src-tauri/src/measure.rs`), the
// editor (through CodeMirror's DOM lookup) and the results column's rows.

import { EditorView } from '@codemirror/view';
import { invoke } from '@tauri-apps/api/core';
import { SETTINGS } from './settings/registry';

/** How many timed edits, after one untimed edit that warms the path. */
const KEYSTROKES = 30;
/** How long the app sits idle before memory is read, and how long the reading may take. */
const SETTLE_MS = 5_000;
const READING_MS = 3_000;
/** Longest wait for any one step, so a broken build fails instead of hanging. */
const STEP_TIMEOUT_MS = 30_000;

/** The measured code: line 3's result is twice the number on line 2. */
const code = (n: number) => `// Jolt measurement\nconst n = ${n};\nn * 2;\n`;
/** Line 2 alone, which each timed edit changes, as typing a digit would. */
const line2 = (n: number) => `const n = ${n};`;

/**
 * The text of the current, not outdated, result on `line`, or null.
 * @param root the element that holds the results column
 * @param line 1-based line number
 */
export function currentResult(root: ParentNode, line: number): string | null {
  const button = root.querySelector<HTMLElement>(`button[data-line="${line}"]`);
  if (!button || button.closest('li')?.dataset.outdated) return null;
  return button.title.split('\n')[0] ?? null;
}

const epoch = () => performance.timeOrigin + performance.now();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolves with `performance.now()` at the first animation frame where `check` holds. */
function until(what: string, check: () => boolean): Promise<number> {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const frame = (now: number) => {
      if (check()) resolve(now);
      else if (now - started > STEP_TIMEOUT_MS) reject(new Error(`timed out waiting for ${what}`));
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

function report(line: Record<string, unknown>, done = false): Promise<void> {
  return invoke('measure_report', { line: JSON.stringify(line), done });
}

/** Runs the measurement and exits the app. Any failure is reported, then the app exits too. */
export async function measure(): Promise<void> {
  try {
    const editor = () => document.querySelector<HTMLElement>('.cm-editor');
    await until('the editor', () => editor()?.contains(document.activeElement) ?? false);
    await report({ event: 'interactive', at: epoch() });

    const body = document.body;
    // Line 3 of the welcome snippet is `greeting.toUpperCase();`.
    await until('the first result', () => currentResult(body, 3) === '"HELLO, WORLD"');
    await report({ event: 'first-result', at: epoch() });

    await pause(SETTLE_MS);
    await report({ event: 'idle', at: epoch() });
    await pause(READING_MS);

    const view = EditorView.findFromDOM(editor() as HTMLElement);
    if (!view) throw new Error('no editor view');
    const samples: number[] = [];
    for (let i = 0; i <= KEYSTROKES; i += 1) {
      const n = 1000 + i;
      // The first edit replaces the welcome snippet and is not timed; the rest change line 2 only.
      const { from, to } =
        i === 0 ? { from: 0, to: view.state.doc.length } : view.state.doc.line(2);
      const started = performance.now();
      view.dispatch({
        changes: { from, to, insert: i === 0 ? code(n) : line2(n) },
        userEvent: 'input.type',
      });
      const shown = await until(`result ${2 * n}`, () => currentResult(body, 3) === String(2 * n));
      if (i > 0) samples.push(shown - started);
    }
    // A fresh data folder has default settings, so live mode waits this long after typing.
    const pauseMs = SETTINGS['run.debounceMs'].default;
    await report({ event: 'latency', samples, pauseMs }, true);
  } catch (error) {
    await report({ event: 'error', message: String(error) }, true);
  }
}
