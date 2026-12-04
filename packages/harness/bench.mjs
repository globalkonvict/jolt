// bench.mjs: benchmark mode's measuring loop, exposed to the code as `__jolt.bench`.
//
// Why it exists: BUILD_BRIEF section 3.3 asks to compare selections with a
// warm-up and report operations per second with their variance. The app
// appends one call to the tab's code and runs it without instrumentation, so
// what is timed is the user's code alone (ADR 0025).
// Talks to: harness.mjs, which puts it on `__jolt`; the app reads the JSON text
// it returns as the value of the line that called it.

/** Each case first runs untimed for this long, so the engine compiles it. */
const WARMUP_MS = 100;
/** Then it is timed for about this long. */
const SAMPLE_MS = 500;
/** One timed batch repeats the case until it takes at least this long, well above the timer's resolution. */
const BATCH_MS = 20;
/** At least this many batches are timed, however slow the case. */
const MIN_SAMPLES = 5;
/** At most this many, however fast. */
const MAX_SAMPLES = 100;
/** Two-sided 95% Student's t values for 1 to 30 degrees of freedom; 1.96 beyond. */
const T95 = [
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145,
  2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048,
  2.045, 2.042,
];

/**
 * One case's result: operations per second, the relative margin of error in
 * percent at 95% confidence, and how many batches were timed; or why it was not timed.
 * @typedef {{ hz: number, rme: number, samples: number } | { error: string }} BenchResult
 */

/** Written, never read: keeps each result alive, so the engine cannot drop the work as unused. */
let _sink;

/**
 * Times each case in turn and returns the results as JSON text, in case order.
 * @param {(() => unknown)[]} cases
 * @returns {string}
 */
export function bench(cases) {
  const results = cases.map(measure);
  _sink = undefined;
  return JSON.stringify(results);
}

/**
 * @param {() => unknown} fn
 * @returns {BenchResult}
 */
function measure(fn) {
  try {
    // shortcut: a case returning a promise is not timed; await each call in batches when users need it (docs/ROADMAP.md).
    if (fn() instanceof Promise) return { error: 'async' };
    // A loop of its own per case, so one case's call site never slows the next.
    const loop = /** @type {(fn: () => unknown, n: number) => unknown} */ (
      new Function('fn', 'n', 'let last; for (let i = 0; i < n; i++) last = fn(); return last;')
    );
    let n = 1;
    for (let ms = time(loop, fn, n); ms < BATCH_MS && n < 1e9; ms = time(loop, fn, n)) {
      // Aim straight at the batch length; a batch too fast to measure grows a hundredfold.
      n = ms > 0 ? Math.max(n * 2, Math.ceil((n * BATCH_MS * 1.2) / ms)) : n * 100;
    }
    const warm = performance.now() + WARMUP_MS;
    while (performance.now() < warm) time(loop, fn, n);
    /** @type {number[]} */
    const hz = [];
    const end = performance.now() + SAMPLE_MS;
    while (hz.length < MIN_SAMPLES || (hz.length < MAX_SAMPLES && performance.now() < end)) {
      hz.push((n * 1000) / time(loop, fn, n));
    }
    return summary(hz);
  } catch (error) {
    return { error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
}

/**
 * Milliseconds that `n` calls of `fn` take.
 * @param {(fn: () => unknown, n: number) => unknown} loop
 * @param {() => unknown} fn
 * @param {number} n
 */
function time(loop, fn, n) {
  const start = performance.now();
  _sink = loop(fn, n);
  return performance.now() - start;
}

/**
 * The mean rate and its relative margin of error.
 * @param {number[]} hz
 * @returns {{ hz: number, rme: number, samples: number }}
 */
export function summary(hz) {
  const mean = hz.reduce((a, b) => a + b, 0) / hz.length;
  const variance = hz.reduce((a, b) => a + (b - mean) ** 2, 0) / (hz.length - 1);
  const t = T95[hz.length - 2] ?? 1.96;
  const rme = ((t * Math.sqrt(variance / hz.length)) / mean) * 100;
  return { hz: mean, rme, samples: hz.length };
}
