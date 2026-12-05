// measurements.test.ts: the landing page's numbers come straight from scripts/measure, labelled.

import { describe, expect, it } from 'vitest';
import { keystrokeWorkMs, type Measurements, measuredLabel, measuredRows } from './measurements';

const sample: Measurements = {
  date: '2026-12-05',
  commit: 'abc1234',
  machine: { cpu: 'Apple M4', memoryGb: 16, os: 'macOS 27.0.1', arch: 'arm64' },
  runtime: 'Node.js 26.9.0',
  launches: 5,
  installers: [{ name: 'dmg/Jolt_0.1.0_aarch64.dmg', bytes: 7.42 * 1024 ** 2 }],
  startupJsBytes: 0.78 * 1024 ** 2,
  transform: { p95Ms: 0.123, runs: 2000 },
  coldStartMs: { median: 352, all: [731, 352, 356, 345, 341] },
  firstResultMs: { median: 468 },
  idleMemoryBytes: { total: 304.2 * 1024 ** 2, app: 1, webview: 1, runner: 1 },
  keystrokeMs: { p50: 350, p95: 351, samples: 150, pauseMs: 300 },
};

describe('measurements', () => {
  it('turns each measured number into a row with its unit', () => {
    const rows = Object.fromEntries(measuredRows(sample).map((r) => [r.name, r]));
    expect(rows['Launch to a window you can type in'].value).toBe('352 ms');
    expect(rows['Keystroke to result'].note).toContain('300 ms is the pause after typing');
    expect(rows['Memory at idle'].value).toBe('304 MB');
    expect(rows.Installer).toEqual({
      name: 'Installer',
      value: '7.4 MB',
      note: 'Jolt_0.1.0_aarch64.dmg',
    });
    expect(rows['JavaScript loaded at start-up'].value).toBe('0.78 MB');
  });

  it('separates the work from the pause after typing', () => {
    expect(keystrokeWorkMs(sample)).toBe(50);
  });

  it('labels the numbers with machine, date, runtime and commit', () => {
    expect(measuredLabel(sample)).toBe(
      'Measured on 2026-12-05 on Apple M4, 16 GB, macOS 27.0.1, running Node.js 26.9.0, from commit abc1234',
    );
  });
});
