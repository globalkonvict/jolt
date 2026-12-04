// CompareBar.test.tsx: runtime compare and Deno's permission switches, in the whole window.

import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { finished, runtime, str, value } from '../test/build';
import { renderWindow } from '../test/renderWindow';

describe('runtime compare', () => {
  it('heads a column per runtime, counts the lines that differ, and names them', async () => {
    const { controller, ipc, user } = await renderWindow(
      [runtime(), runtime('bun', 'Bun')],
      "'a'\n'b'\n",
    );
    act(() => controller.setCompare('t1', ['/usr/bin/bun']));
    const [node, bun] = ipc.runs.slice(-2);
    expect(screen.getByText(strings.compare.waiting)).toBeTruthy();
    await act(async () => {
      node.emit(
        value(node.runId, 1, str('a')),
        value(node.runId, 2, str('node')),
        finished(node.runId),
      );
      bun.emit(value(bun.runId, 1, str('a')), value(bun.runId, 2, str('bun')), finished(bun.runId));
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(screen.getByText(strings.compare.differ(1))).toBeTruthy();
    // The column head; the runtime picker lists the same name.
    expect(screen.getByTitle('/usr/bin/bun').textContent).toBe('Bun 24.1.0');
    const differing = screen.getByRole('button', {
      name: /^Line 2: Node.js 24.1.0 "node"; Bun 24.1.0 "bun"/,
    });
    expect(differing.getAttribute('aria-label')).toContain('The runtimes differ');
    expect(differing.closest('li')?.dataset.differs).toBe('true');
    expect(screen.getByRole('button', { name: /^Line 1:/ }).closest('li')?.dataset.agrees).toBe(
      'true',
    );
    // The inspector lists every runtime's result in full, as the columns cut them to fit.
    await user.click(differing);
    expect(screen.getByText(strings.compare.differsHere)).toBeTruthy();
    const list = screen.getByLabelText(strings.compare.runtimesLabel);
    expect(
      within(list)
        .getAllByRole('term')
        .map((t) => t.textContent),
    ).toEqual(['Node.js 24.1.0', 'Bun 24.1.0']);
    expect(
      within(list)
        .getAllByRole('definition')
        .map((d) => d.textContent),
    ).toEqual(['"node"', '"bun"']);
    await user.click(screen.getByRole('button', { name: strings.compare.stop }));
    expect(controller.app.get().tabs[0].compare).toEqual([]);
    expect(screen.queryByText(strings.compare.bar)).toBeNull();
  });
});

describe('Deno permissions', () => {
  it('says when a Deno tab runs with switches off, and opens Settings on them', async () => {
    const { controller, user } = await renderWindow([runtime('deno', 'Deno')]);
    expect(screen.queryByRole('button', { name: /^Limited permissions/ })).toBeNull();
    act(() => controller.setSetting('runtimes.denoNet', false));
    const item = screen.getByRole('button', { name: /^Limited permissions/ });
    expect(item.getAttribute('title')).toBe(strings.status.limitedTitle(['use the network']));
    expect(controller.runs.get()).toBeDefined();
    await user.click(item);
    expect(controller.app.get().screen).toBe('settings');
    expect(screen.getByRole('searchbox', { name: strings.settings.search })).toHaveProperty(
      'value',
      'deno',
    );
    expect(screen.getByRole('checkbox', { name: 'Deno may use the network' })).toHaveProperty(
      'checked',
      false,
    );
    // One sub-head carries what every switch shares.
    expect(
      screen.getAllByRole('heading', { name: strings.settings.denoPermissions.title }),
    ).toHaveLength(1);
    expect(screen.getByText(strings.settings.denoPermissions.help)).toBeTruthy();
  });

  it('sends the switches with every run', async () => {
    const { controller, ipc } = await renderWindow([runtime('deno', 'Deno')]);
    act(() => controller.setSetting('runtimes.denoRead', false));
    act(() => controller.run('t1'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(ipc.runs.at(-1)?.spec.permissions).toMatchObject({ read: false, net: true });
  });
});
