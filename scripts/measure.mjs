#!/usr/bin/env node
// scripts/measure.mjs: measures the release build and, with --write, records the numbers.
//
// Why it exists: BUILD_BRIEF sections 3.4 and 16 ask for installer size,
// start-up JavaScript, transform p95, cold start, idle memory and
// keystroke-to-result latency, measured and labelled with machine and date.
// The last three come from the real app in measurement mode (ADR 0028): it is
// launched five times with `JOLT_MEASURE` set to a fresh folder, and it prints
// its own timings. The first three reuse `check-budgets.mjs`, so the budget
// check and this report always agree. `--write` saves `docs/measurements.json`
// and the "Latest measurement" part of `docs/PERFORMANCE.md`; the website reads the JSON.
// Talks to: the release build in target/release, `ps`, cargo, git, check-budgets.mjs.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, release, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { measureFrontend, measureInstallers, measureTransform } from './check-budgets.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const LAUNCHES = 5;
const LAUNCH_TIMEOUT_MS = 120_000;
const PREFIX = 'JOLT_MEASURE ';
const START = '<!-- measure:start -->';
const END = '<!-- measure:end -->';

/**
 * The value at percentile `p` (0 to 100) by the nearest-rank method.
 * @param {number[]} values
 * @param {number} p
 */
export function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

/**
 * One measurement event from a line the app printed, or null for any other line.
 * @param {string} line
 * @returns {Record<string, any> | null}
 */
export function parseLine(line) {
  return line.startsWith(PREFIX) ? JSON.parse(line.slice(PREFIX.length)) : null;
}

/**
 * The rows of `ps -axo pid=,ppid=,rss=,comm=`, with resident memory in bytes.
 * @param {string} text
 */
export function parsePs(text) {
  return text
    .split('\n')
    .map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/))
    .filter((m) => m !== null)
    .map(([, pid, ppid, rss, command]) => ({
      pid: Number(pid),
      ppid: Number(ppid),
      bytes: Number(rss) * 1024,
      command,
    }));
}

/**
 * The app's resident memory, split into the app, its webview and its runner.
 * The webview is WebKit's processes: on macOS they are not the app's children,
 * so they are the ones that appeared after launch; on Linux they are children.
 * Every other descendant of the app is the warm runner and what it started.
 * Each process is counted once.
 * @param {ReturnType<typeof parsePs>} rows
 * @param {number} appPid
 * @param {Set<number>} before PIDs that existed before the launch
 */
export function memoryOf(rows, appPid, before) {
  const tree = new Set([appPid]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const row of rows) {
      if (tree.has(row.ppid) && !tree.has(row.pid)) {
        tree.add(row.pid);
        grew = true;
      }
    }
  }
  const isWebview = (/** @type {(typeof rows)[number]} */ r) =>
    /WebKit/.test(r.command) && r.pid !== appPid && (tree.has(r.pid) || !before.has(r.pid));
  const total = (/** @type {(r: (typeof rows)[number]) => boolean} */ keep) =>
    rows.filter(keep).reduce((sum, r) => sum + r.bytes, 0);
  return {
    app: total((r) => r.pid === appPid),
    webview: total(isWebview),
    runner: total((r) => tree.has(r.pid) && r.pid !== appPid && !isWebview(r)),
  };
}

/** The release app's executable for this platform. */
function appBinary() {
  if (process.platform === 'darwin') {
    return join(root, 'target/release/bundle/macos/Jolt.app/Contents/MacOS/jolt-desktop');
  }
  return join(
    root,
    'target/release',
    process.platform === 'win32' ? 'jolt-desktop.exe' : 'jolt-desktop',
  );
}

function processes() {
  if (process.platform === 'win32') return null;
  return parsePs(spawnSync('ps', ['-axo', 'pid=,ppid=,rss=,comm='], { encoding: 'utf8' }).stdout);
}

/**
 * Launches the app once in measurement mode and collects its numbers.
 * @param {string} binary
 */
function launch(binary) {
  const folder = mkdtempSync(join(tmpdir(), 'jolt-measure-'));
  const before = new Set((processes() ?? []).map((r) => r.pid));
  const launchedAt = Date.now();
  const app = spawn(binary, [], { env: { ...process.env, JOLT_MEASURE: folder } });
  /** @type {Record<string, any>} */
  const events = {};
  let pending = '';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      app.kill();
      reject(new Error(`the app did not finish within ${LAUNCH_TIMEOUT_MS / 1000} s`));
    }, LAUNCH_TIMEOUT_MS);
    app.stdout.on('data', (chunk) => {
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const event of lines.map(parseLine).filter((e) => e !== null)) {
        events[event.event] = event;
        const rows = event.event === 'idle' ? processes() : null;
        if (rows && app.pid) events.memory = memoryOf(rows, app.pid, before);
      }
    });
    app.on('exit', () => {
      clearTimeout(timer);
      rmSync(folder, { recursive: true, force: true });
      if (events.error) return reject(new Error(`the app reported: ${events.error.message}`));
      if (!events.latency) return reject(new Error('the app exited before it finished measuring'));
      resolve({
        coldStartMs: events.interactive.at - launchedAt,
        firstResultMs: events['first-result'].at - launchedAt,
        memory: events.memory ?? null,
        samples: /** @type {number[]} */ (events.latency.samples),
        pauseMs: /** @type {number} */ (events.latency.pauseMs),
      });
    });
  });
}

function run(/** @type {string} */ cmd, /** @type {string[]} */ args) {
  return spawnSync(cmd, args, { cwd: root, encoding: 'utf8' }).stdout?.trim() ?? '';
}

function machine() {
  const os =
    process.platform === 'darwin'
      ? `macOS ${run('sw_vers', ['-productVersion'])}`
      : `${process.platform === 'win32' ? 'Windows' : 'Linux'} ${release()}`;
  return {
    cpu: cpus()[0]?.model ?? 'unknown',
    memoryGb: Math.round(totalmem() / 1024 ** 3),
    os,
    arch: process.arch,
  };
}

const round = (/** @type {number} */ n, /** @type {number} */ digits = 0) =>
  Number(n.toFixed(digits));

async function main() {
  const binary = appBinary();
  if (!existsSync(binary)) {
    console.error(
      `measure: no release build at ${binary}. Run \`pnpm --filter desktop build:release\`.`,
    );
    process.exit(1);
  }
  const launches = [];
  for (let i = 1; i <= LAUNCHES; i += 1) {
    const result = await launch(binary);
    console.log(
      `launch ${i}: interactive ${round(result.coldStartMs)} ms, first result ${round(result.firstResultMs)} ms`,
    );
    launches.push(result);
  }
  const transform = measureTransform();
  const frontend = measureFrontend();
  if ('error' in transform || 'error' in frontend) {
    console.error(
      `measure: ${'error' in transform ? transform.error : ''} ${'error' in frontend ? frontend.error : ''}`,
    );
    process.exit(1);
  }
  const memories = launches.map((l) => l.memory).filter((m) => m !== null);
  const totals = memories.map((m) => m.app + m.webview + m.runner);
  const middle = memories[totals.indexOf(percentile(totals, 50))];
  const samples = launches.flatMap((l) => l.samples);
  const node = run('node', ['--version']);
  const dirty = run('git', ['status', '--porcelain']) !== '';
  const result = {
    date: new Date().toISOString().slice(0, 10),
    commit: `${run('git', ['rev-parse', '--short', 'HEAD'])}${dirty ? ' (with uncommitted changes)' : ''}`,
    machine: machine(),
    runtime: `Node.js ${node.replace(/^v/, '')}`,
    launches: LAUNCHES,
    installers: measureInstallers(),
    startupJsBytes: frontend.bytes,
    transform: { p95Ms: transform.p95Ms, runs: transform.runs },
    coldStartMs: {
      median: round(
        percentile(
          launches.map((l) => l.coldStartMs),
          50,
        ),
      ),
      all: launches.map((l) => round(l.coldStartMs)),
    },
    firstResultMs: {
      median: round(
        percentile(
          launches.map((l) => l.firstResultMs),
          50,
        ),
      ),
    },
    idleMemoryBytes: middle
      ? { total: middle.app + middle.webview + middle.runner, ...middle }
      : null,
    keystrokeMs: {
      p50: round(percentile(samples, 50)),
      p95: round(percentile(samples, 95)),
      samples: samples.length,
      pauseMs: launches[0].pauseMs,
    },
  };
  console.log(JSON.stringify(result, null, 2));
  if (process.argv.includes('--write')) {
    writeFileSync(join(root, 'docs/measurements.json'), `${JSON.stringify(result, null, 2)}\n`);
    const path = join(root, 'docs/PERFORMANCE.md');
    const text = readFileSync(path, 'utf8');
    const [head, rest] = text.split(START);
    const tail = rest?.split(END)[1];
    if (tail === undefined)
      throw new Error(`docs/PERFORMANCE.md needs the ${START} and ${END} markers`);
    writeFileSync(path, `${head}${START}\n${performanceMarkdown(result)}${END}${tail}`);
    // Both files are checked by `format: js/ts/json`, so they are written in its style.
    spawnSync('pnpm', ['exec', 'biome', 'format', '--write', 'docs/measurements.json', path], {
      cwd: root,
      shell: process.platform === 'win32',
    });
    console.log('measure: wrote docs/measurements.json and docs/PERFORMANCE.md');
  }
}

/**
 * The "Latest measurement" part of PERFORMANCE.md.
 * @param {Record<string, any>} m the measurement
 */
export function performanceMarkdown(m) {
  const mb = (/** @type {number} */ bytes) => `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  const memory = m.idleMemoryBytes
    ? `${mb(m.idleMemoryBytes.total)} (app ${mb(m.idleMemoryBytes.app)}, webview ${mb(m.idleMemoryBytes.webview)}, Node.js runners ${mb(m.idleMemoryBytes.runner)})`
    : 'not measured on this platform';
  const rows = [
    [
      'Installer',
      m.installers.map((/** @type {any} */ i) => `${mb(i.bytes)} (\`${i.name}\`)`).join(', '),
    ],
    // Two decimals, as the budget check prints it.
    [
      'JavaScript loaded at start-up, uncompressed',
      `${(m.startupJsBytes / 1024 ** 2).toFixed(2)} MB`,
    ],
    [
      'Transform p95, 200-line reference snippet',
      `${m.transform.p95Ms} ms over ${m.transform.runs} runs`,
    ],
    [
      'Cold start to an interactive window',
      `${m.coldStartMs.median} ms median of ${m.launches} launches (${m.coldStartMs.all.join(', ')} ms)`,
    ],
    ['Start to the first result on screen', `${m.firstResultMs.median} ms median`],
    ['Idle memory, resident', memory],
    [
      'Keystroke to result, live mode',
      `${m.keystrokeMs.p50} ms median, ${m.keystrokeMs.p95} ms p95 over ${m.keystrokeMs.samples} edits, including the ${m.keystrokeMs.pauseMs} ms pause after typing`,
    ],
  ];
  return [
    `Measured on ${m.date} from commit \`${m.commit}\`: ${m.machine.cpu}, ${m.machine.memoryGb} GB, ${m.machine.os} (${m.machine.arch}), ${m.runtime}. Produced by \`node scripts/measure.mjs --write\`; the same numbers are in \`docs/measurements.json\`.`,
    '',
    '| Measure | Result |',
    '| --- | --- |',
    ...rows.map(([name, value]) => `| ${name} | ${value} |`),
    '',
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
