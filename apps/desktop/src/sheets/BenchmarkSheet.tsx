// BenchmarkSheet.tsx: times the editor's selections against each other and shows the results.
//
// Why it exists: benchmark mode (BUILD_BRIEF section 3.3, ADR 0025). The sheet
// reads the selections when it opens and starts at once. It shows a table of
// operations per second with their margin of error and how each compares with
// the fastest, and says plainly that it is a micro-benchmark. Closing it ends
// the benchmark and its runner.
// Talks to: the controller (`benchmark`, `stopBenchmark`, `endBenchmark`, the
// benchmark run's state), `bench/program.ts`.

import { useEffect, useState } from 'react';
import { clearKept } from '../bench/kept';
import {
  type BenchCase,
  type BenchResult,
  casesFrom,
  ESTIMATED_MS_PER_CASE,
  outcomeOf,
  type Verdict,
  verdicts,
} from '../bench/program';
import { label } from '../commands/keys';
import type { CommandContext } from '../commands/registry';
import { keysOf } from '../commands/useCommands';
import { benchKey, runtimeName, runtimeOf } from '../state/session';
import { useStore } from '../state/store';
import { MOD_KEY, plainTitle, strings } from '../strings';
import table from '../viewers/Table.module.css';
import styles from './BenchmarkSheet.module.css';
import { Sheet } from './Sheet';
import sheet from './Sheet.module.css';

const RATE = new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 });
const FULL = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const TIMES = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 });

/** The benchmark sheet for the active tab and editor. */
export function BenchmarkSheet({ context }: { context: CommandContext }) {
  const { controller, tab, view } = context;
  const [cases] = useState<BenchCase[]>(() => (view ? casesFrom(view.state) : []));
  const [line, setLine] = useState<number | null>(null);
  const run = useStore(controller.runs, (all) => all[benchKey(tab.id)]);
  const runtime = useStore(controller.app, (s) => runtimeOf(s.runtimes, tab));
  const enough = cases.length >= 2;

  useEffect(() => {
    if (!enough) return;
    setLine(controller.benchmark(tab.id, cases));
    return () => {
      controller.endBenchmark(tab.id);
      // Once the sheet has closed, the kept selections have been used: the next benchmark
      // starts from the editor's own. Not before, so they stay marked while the table shows.
      if (view && controller.app.get().sheet !== 'benchmark') clearKept(view);
    };
  }, [controller, tab.id, cases, enough, view]);

  const outcome = line === null ? null : outcomeOf(run, line, cases);
  const results = outcome?.state === 'done' ? outcome.results : null;
  const judged = results ? verdicts(results) : [];
  const running = outcome?.state === 'running';
  const seconds = Math.max(1, Math.round((cases.length * ESTIMATED_MS_PER_CASE) / 1000));

  return (
    <Sheet title={strings.bench.title} wide>
      {enough ? (
        <div className={table.scroll}>
          <table className={`${table.table} ${styles.table}`}>
            <thead>
              <tr className={`${table.headRow} ${table.labels}`}>
                <th scope="col">{strings.bench.columns.selection}</th>
                <th scope="col" className={styles.number}>
                  {strings.bench.columns.rate}
                </th>
                <th scope="col" className={styles.number}>
                  {strings.bench.columns.margin}
                </th>
                <th scope="col">{strings.bench.columns.verdict}</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the list is fixed for the sheet's life, so a selection is its position.
                <tr key={index} className={table.row}>
                  <th scope="row" className={styles.selection}>
                    <span>{strings.bench.selection(index + 1, c.line, c.endLine)}</span>
                    <code className={styles.code} title={c.text}>
                      {c.text.trim().split('\n')[0]}
                    </code>
                  </th>
                  <ResultCells result={results?.[index] ?? null} verdict={judged[index] ?? null} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.lead}>
          {strings.bench.needTwo(
            MOD_KEY,
            label(keysOf('run.keepSelection')[0]),
            plainTitle(strings.commands['run.benchmark']),
          )}
        </p>
      )}
      {enough && (
        <p
          className={`${styles.status} ${outcome?.state === 'failed' ? sheet.error : ''}`}
          role="status"
        >
          {running && strings.bench.running(seconds)}
          {outcome?.state === 'failed' && outcome.message}
        </p>
      )}
      {enough && runtime && (
        <p className={styles.caveat}>{strings.bench.caveat(runtimeName(runtime))}</p>
      )}
      <div className={sheet.actions}>
        <span className={sheet.spacer} />
        <button type="button" className={sheet.button} onClick={() => controller.openSheet(null)}>
          {strings.bench.close}
        </button>
        {enough &&
          (running ? (
            <button
              type="button"
              className={`${sheet.button} ${sheet.primary}`}
              onClick={() => controller.stopBenchmark(tab.id)}
            >
              {strings.bench.stop}
            </button>
          ) : (
            <button
              type="button"
              className={`${sheet.button} ${sheet.primary}`}
              onClick={() => setLine(controller.benchmark(tab.id, cases))}
            >
              {strings.bench.again}
            </button>
          ))}
      </div>
    </Sheet>
  );
}

/** The rate, margin and verdict of one case; empty while it is being measured. */
function ResultCells({ result, verdict }: { result: BenchResult | null; verdict: Verdict | null }) {
  if (result === null) {
    return (
      <>
        <td className={`${table.cell} ${styles.number}`} />
        <td className={`${table.cell} ${styles.number}`} />
        <td className={table.cell} />
      </>
    );
  }
  if ('error' in result) {
    return (
      <td colSpan={3} className={`${table.cell} ${styles.words} ${styles.wrap} ${sheet.error}`}>
        {result.error === 'async' ? strings.bench.async : strings.bench.threw(result.error)}
      </td>
    );
  }
  return (
    <>
      <td
        className={`${table.cell} ${styles.number}`}
        title={strings.bench.rateTitle(FULL.format(result.hz), result.samples)}
      >
        {RATE.format(result.hz)}
      </td>
      <td className={`${table.cell} ${styles.number} ${styles.muted}`}>
        {strings.bench.margin(result.rme.toFixed(1))}
      </td>
      <td className={`${table.cell} ${styles.words}`} data-verdict={verdict?.kind}>
        {verdict?.kind === 'fastest' && strings.bench.fastest}
        {verdict?.kind === 'tie' && strings.bench.tie}
        {verdict?.kind === 'slower' && strings.bench.slower(TIMES.format(verdict.times))}
      </td>
    </>
  );
}
