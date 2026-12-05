// measurements.ts: the numbers from `scripts/measure`, as rows for the landing page.
//
// Why it exists: BUILD_BRIEF section 12 allows a figure on the website only if
// `scripts/measure` produced it and it is labelled with machine and date. The
// page reads `docs/measurements.json`, written by that script, so the website,
// PERFORMANCE.md and the README never disagree (ADR 0028).
// Talks to: `docs/measurements.json`.

import measured from '../../../../docs/measurements.json';

/** What `scripts/measure.mjs --write` saves. */
export type Measurements = typeof measured;

/** One row of the measured table. */
export interface MeasuredRow {
  /** What was measured. */
  name: string;
  /** The number with its unit. */
  value: string;
  /** What the number includes, or null. */
  note: string | null;
}

const mb = (bytes: number, digits = 1) => `${(bytes / 1024 ** 2).toFixed(digits)} MB`;

/** The rows, in the order a visitor cares about them. */
export function measuredRows(m: Measurements = measured): MeasuredRow[] {
  const installer = m.installers[0];
  return [
    {
      name: 'Launch to a window you can type in',
      value: `${m.coldStartMs.median} ms`,
      note: `median of ${m.launches} launches`,
    },
    {
      name: 'Launch to the first result',
      value: `${m.firstResultMs.median} ms`,
      note: 'includes finding and starting the runtime',
    },
    {
      name: 'Keystroke to result',
      value: `${m.keystrokeMs.p50} ms`,
      note: `of which ${m.keystrokeMs.pauseMs} ms is the pause after typing, a setting`,
    },
    {
      name: 'Memory at idle',
      value: mb(m.idleMemoryBytes.total, 0),
      note: 'the app, its webview and two Node.js processes',
    },
    {
      name: 'Installer',
      value: mb(installer.bytes),
      note: installer.name.split('/').pop() ?? null,
    },
    { name: 'JavaScript loaded at start-up', value: mb(m.startupJsBytes, 2), note: 'uncompressed' },
    {
      name: 'Transform of a 200-line file',
      value: `${m.transform.p95Ms} ms`,
      note: '95th percentile',
    },
  ];
}

/** Keystroke to result without live mode's pause: the engine and the window. */
export function keystrokeWorkMs(m: Measurements = measured): number {
  return m.keystrokeMs.p50 - m.keystrokeMs.pauseMs;
}

/** The label every figure must carry: machine, date, runtime and commit. */
export function measuredLabel(m: Measurements = measured): string {
  const { cpu, memoryGb, os } = m.machine;
  return `Measured on ${m.date} on ${cpu}, ${memoryGb} GB, ${os}, running ${m.runtime}, from commit ${m.commit}`;
}
