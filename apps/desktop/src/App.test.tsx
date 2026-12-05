// App.test.tsx: the main window, driven by keyboard on a hand-driven backend.

import type { Preview } from '@jolt/protocol';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ControllerContext } from './state/context';
import { createController } from './state/controller';
import { newTab } from './state/session';
import { strings } from './strings';
import { error, finished, log, num, runtime, str, value } from './test/build';
import { fakeIpc } from './test/fakeIpc';
import { startThemes } from './theme/themes';

const code =
  'const a = 1\na\nconsole.log("hi")\nconst o = { deep: {} }\nfor (const i of [1, 2]) i //?\n';
const deep: Preview = { kind: 'truncated', summary: 'Object', handle: 9 };
const obj: Preview = {
  kind: 'object',
  constructor: 'Object',
  entries: [{ key: 'deep', value: deep }],
  handle: null,
};

async function renderApp() {
  const ipc = fakeIpc({ runtimes: [runtime(), runtime('deno', 'Deno')] });
  const controller = createController(ipc, {
    tabs: [newTab('t1', 'scratch.ts', code)],
    activeId: 't1',
  });
  render(
    <ControllerContext.Provider value={controller}>
      <App themes={startThemes(ipc, controller.settings)} />
    </ControllerContext.Provider>,
  );
  await act(() => controller.init());
  const run = ipc.runs[0];
  await act(async () => {
    run.emit(
      { type: 'runStarted', runId: run.runId },
      value(run.runId, 2, num(1)),
      log(run.runId, 3, [str('hi')]),
      value(run.runId, 4, obj),
      value(run.runId, 5, num(1), 0),
      value(run.runId, 5, num(2), 1),
      finished(run.runId),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return { ipc, controller, user: userEvent.setup() };
}

describe('App', () => {
  it('shows each result beside its line and says the run finished', async () => {
    await renderApp();
    const results = screen.getByRole('region', { name: strings.results.label });
    expect(within(results).getByRole('button', { name: 'Line 2: 1' })).toBeTruthy();
    expect(within(results).getByRole('button', { name: 'Line 3: hi' })).toBeTruthy();
    expect(within(results).getByText(strings.results.more(2))).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(strings.status.finished('1.5'));
    expect(screen.getByRole('contentinfo').textContent).toContain('Node.js 24.1.0');
  });

  it('moves through results with the arrow keys and opens one in the inspector', async () => {
    const { user, ipc } = await renderApp();
    const first = screen.getByRole('button', { name: 'Line 2: 1' });
    expect(first.tabIndex).toBe(0);
    first.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    const objectRow = screen.getByRole('button', { name: /^Line 4:/ });
    expect(document.activeElement).toBe(objectRow);
    await user.keyboard('{Enter}');
    const tree = screen.getByRole('tree', { name: strings.inspector.tree(4) });
    const root = within(tree).getAllByRole('treeitem')[0];
    expect(root.getAttribute('aria-expanded')).toBe('true');
    root.focus();
    await user.keyboard('{ArrowDown}{ArrowRight}');
    expect(ipc.calls).toContain(`expand t1 ${ipc.runs[0].runId} 9`);
    expect(within(tree).getByText(strings.inspector.loading)).toBeTruthy();
    await user.keyboard('{ArrowLeft}');
    expect(within(tree).queryByText(strings.inspector.loading)).toBeNull();
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(root);
  });

  it('steps through the values a loop line reported', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: /^Line 5:/ }));
    expect(screen.getByText(strings.inspector.iteration(2, 2))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: strings.inspector.previous }));
    expect(screen.getByText(strings.inspector.iteration(1, 2))).toBeTruthy();
    // The value-history scrubber follows the same position and moves it too.
    const scrubber = screen.getByRole('slider', { name: strings.inspector.scrub });
    expect(scrubber.getAttribute('aria-valuetext')).toBe(strings.inspector.iteration(1, 2));
    fireEvent.change(scrubber, { target: { value: '2' } });
    expect(screen.getByText(strings.inspector.iteration(2, 2))).toBeTruthy();
  });

  it('shows the console with line links, and switches panels with the arrow keys', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('tab', { name: /Console/ }));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('button', { name: strings.panel.lineLink(3) })).toBeTruthy();
    expect(within(panel).getByText('hi')).toBeTruthy();
    await user.click(within(panel).getByRole('button', { name: strings.panel.lineLink(3) }));
    screen.getByRole('tab', { name: /Console/ }).focus();
    await user.keyboard('{ArrowRight}');
    expect(
      screen.getByRole('tab', { name: strings.panel.inspector }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText(strings.panel.emptyInspector)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: strings.panel.collapse }));
    expect(screen.queryByRole('tabpanel')).toBeNull();
  });

  it('runs on Run and Mod+Enter, switches runtime and mode, and stops', async () => {
    const { user, ipc, controller } = await renderApp();
    await user.click(screen.getByRole('button', { name: strings.strip.run }));
    expect(ipc.runs).toHaveLength(2);
    expect(screen.getByRole('button', { name: strings.strip.stop })).toHaveProperty(
      'disabled',
      false,
    );
    await user.click(screen.getByRole('button', { name: strings.strip.stop }));
    expect(ipc.calls).toContain('stop t1');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(ipc.runs).toHaveLength(3);
    await user.selectOptions(
      screen.getByRole('combobox', { name: strings.strip.runtimeLabel }),
      '/usr/bin/deno',
    );
    expect(ipc.runs.at(-1)?.spec.runtime).toBe('deno');
    await user.click(screen.getByRole('radio', { name: strings.strip.manual }));
    expect(controller.settings.get()['run.mode']).toBe('manual');
  });

  it('shows errors in the column, in the console bar, and dims results on a syntax error', async () => {
    const { ipc, controller } = await renderApp();
    controller.run('t1');
    const run = ipc.runs[1];
    await act(async () => {
      run.emit({ type: 'error', runId: run.runId, error: error(2, 'bad') }, finished(run.runId));
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    const errorRow = screen.getByRole('button', { name: /^Line 2, error: TypeError: bad/ });
    expect(errorRow.getAttribute('aria-label')).toContain(strings.results.changed);
    // The row shows the message; its title, its name and the console bar keep the class name.
    expect(errorRow.textContent).toBe('bad');
    expect(errorRow.getAttribute('title')).toContain('TypeError: bad');
    expect(screen.getByText('TypeError: bad')).toBeTruthy();
    await act(async () => {
      controller.app.update((s) => s);
      controller.runs.update((all) => ({
        ...all,
        t1: {
          ...all.t1,
          stale: true,
          problems: [{ message: 'Unexpected token', line: 1, column: 1 }],
        },
      }));
    });
    // The old run's row is outdated; the syntax error is current.
    const row = (line: number) => document.querySelector(`[data-line="${line}"]`)?.parentElement;
    expect(row(2)?.dataset.outdated).toBe('true');
    expect(row(1)?.dataset.outdated).toBeUndefined();
    expect(screen.getByRole('status').textContent).toBe(strings.status.syntaxError);
  });

  it('offers missing packages in the console bar, installs them, and gives focus back to the code', async () => {
    const ipc = fakeIpc({
      answer: (_spec, runId) => ({
        status: 'started',
        runId,
        warnings: [],
        missingPackages: runId === 100 ? ['zod'] : [],
      }),
    });
    const controller = createController(ipc, {
      tabs: [newTab('t1', 'scratch.ts', "import { z } from 'zod'\n")],
      activeId: 't1',
    });
    render(
      <ControllerContext.Provider value={controller}>
        <App themes={startThemes(ipc, controller.settings)} />
      </ControllerContext.Provider>,
    );
    await act(() => controller.init());
    const user = userEvent.setup();
    const prompt = await screen.findByText(strings.packages.missingTail(1));
    expect(prompt.textContent).toBe(`zod ${strings.packages.missingTail(1)}`);
    await user.click(screen.getByRole('button', { name: strings.packages.install }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByText(strings.packages.missingTail(1))).toBeNull();
    expect(await ipc.packages()).toMatchObject([{ name: 'zod' }]);
    expect(document.activeElement?.closest('.cm-editor')).not.toBeNull();
  });

  it('gives focus back to the code when a sheet opened from the palette closes, and on Stop comparing', async () => {
    const { controller, user } = await renderApp();
    const inEditor = () => document.activeElement?.closest('.cm-editor') ?? null;
    act(() => controller.openSheet('palette'));
    // The palette's own field has focus, and is gone once the compare sheet replaces it.
    act(() => controller.openSheet('compare'));
    const deno = screen.getByRole('checkbox', { name: /Deno/ });
    await user.click(deno);
    await user.click(screen.getByRole('button', { name: strings.compare.start }));
    expect(inEditor()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: strings.compare.stop }));
    expect(controller.app.get().tabs[0].compare).toEqual([]);
    expect(inEditor()).not.toBeNull();
  });
});
