// measure.test.mjs: the measure script's statistics, parsing and memory sums.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memoryOf, parseLine, parsePs, percentile, performanceMarkdown } from '../measure.mjs';

test('percentile uses the nearest rank', () => {
  const values = [5, 1, 4, 2, 3];
  assert.equal(percentile(values, 50), 3);
  assert.equal(percentile(values, 95), 5);
  assert.equal(percentile([7], 95), 7);
});

test('only measurement lines are events', () => {
  assert.deepEqual(parseLine('JOLT_MEASURE {"event":"idle","at":12.5}'), {
    event: 'idle',
    at: 12.5,
  });
  assert.equal(parseLine('some other log line'), null);
});

test('memory counts the app, its new WebKit processes and its runner, each once', () => {
  const rows = parsePs(
    [
      '  100     1  1000 /Applications/Jolt.app/Contents/MacOS/jolt-desktop',
      '  101   100  2000 /opt/homebrew/bin/node',
      '  102   101   500 /opt/homebrew/bin/node',
      '  200     1  3000 /System/.../com.apple.WebKit.WebContent',
      '  201     1  9000 /System/.../com.apple.WebKit.WebContent',
      '  300   100   400 /usr/lib/WebKitWebProcess',
      '  999     1  7777 /usr/bin/unrelated',
      'not a ps line',
    ].join('\n'),
  );
  assert.equal(rows.length, 7);
  assert.equal(rows[0].bytes, 1000 * 1024);
  // 201 belonged to another app before the launch, so it is not counted.
  const memory = memoryOf(rows, 100, new Set([1, 201, 999]));
  assert.deepEqual(memory, { app: 1000 * 1024, webview: 3400 * 1024, runner: 2500 * 1024 });
});

test('the report names the machine, the date and the commit', () => {
  const markdown = performanceMarkdown({
    date: '2026-12-05',
    commit: 'abc1234',
    machine: { cpu: 'Apple M4', memoryGb: 16, os: 'macOS 27.0.1', arch: 'arm64' },
    runtime: 'Node.js 26.9.0',
    launches: 5,
    installers: [{ name: 'dmg/Jolt.dmg', bytes: 7.4 * 1024 ** 2 }],
    startupJsBytes: 0.78 * 1024 ** 2,
    transform: { p95Ms: 0.13, runs: 2000 },
    coldStartMs: { median: 400, all: [500, 400, 390, 410, 395] },
    firstResultMs: { median: 700 },
    idleMemoryBytes: null,
    keystrokeMs: { p50: 330, p95: 360, samples: 150, pauseMs: 300 },
  });
  assert.match(
    markdown,
    /Measured on 2026-12-05 from commit `abc1234`: Apple M4, 16 GB, macOS 27\.0\.1/,
  );
  assert.match(markdown, /\| Idle memory, resident \| not measured on this platform \|/);
  assert.match(markdown, /including the 300 ms pause after typing/);
});
