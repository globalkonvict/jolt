// BenchmarkSheet.test.tsx: benchmark mode in the whole window: the selections
// it reads, the run it sends, the table it shows, and closing it.

import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { finished, str, value } from '../test/build';
import { renderWindow } from '../test/renderWindow';

const CODE = 'const xs = [1, 2, 3];\nxs.map((x) => x * 2);\nxs.slice(0, 1);\n';

/** Selects the given [from, to] ranges in the editor. */
function select(...ranges: [number, number][]) {
  const node = document.querySelector('.cm-editor');
  const view = node instanceof HTMLElement ? EditorView.findFromDOM(node) : null;
  if (!view) throw new Error('no editor');
  act(() =>
    view.dispatch({
      selection: EditorSelection.create(
        ranges.map(([from, to]) => EditorSelection.range(from, to)),
      ),
    }),
  );
}

describe('benchmark mode', () => {
  it('times the selections uninstrumented, under its own key, and shows how they compare', async () => {
    const { controller, ipc, user } = await renderWindow(undefined, CODE);
    select([22, 43], [44, 59]);
    const before = ipc.runs.length;
    act(() => controller.openSheet('benchmark'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    const run = ipc.runs.at(-1);
    expect(ipc.runs.length).toBe(before + 1);
    expect(run?.spec).toMatchObject({ tab: 't1#bench', instrument: false, timeoutMs: 5000 + 4000 });
    expect(run?.spec.code.startsWith(CODE)).toBe(true);
    expect(screen.getByText(strings.bench.running(1)).getAttribute('role')).toBe('status');
    expect(screen.getByRole('rowheader', { name: /Selection 2, line 3/ })).toBeTruthy();

    await act(async () => {
      run?.emit(
        value(
          run.runId,
          4,
          str('[{"hz":2000000,"rme":1.5,"samples":40},{"hz":800000,"rme":2,"samples":40}]'),
        ),
        finished(run.runId),
      );
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByRole('cell', { name: '2M' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: strings.bench.fastest })).toBeTruthy();
    expect(screen.getByRole('cell', { name: strings.bench.slower('2.5') })).toBeTruthy();
    expect(screen.getByRole('cell', { name: '±1.5%' })).toBeTruthy();
    // The tab's own results are untouched.
    expect(controller.runs.get().t1?.shown?.values.get(4)).toBeUndefined();

    await user.click(screen.getByRole('button', { name: strings.bench.close }));
    expect(ipc.calls).toContain('close t1#bench');
    expect(controller.runs.get()['t1#bench']).toBeUndefined();
  });

  it('asks for two selections when there are fewer, and runs nothing', async () => {
    const { controller, ipc } = await renderWindow(undefined, CODE);
    select([22, 43]);
    const before = ipc.runs.length;
    act(() => controller.openSheet('benchmark'));
    expect(screen.getByText(/Select two or more pieces of code/)).toBeTruthy();
    expect(ipc.runs.length).toBe(before);
    expect(screen.queryByRole('button', { name: strings.bench.again })).toBeNull();
  });
});
