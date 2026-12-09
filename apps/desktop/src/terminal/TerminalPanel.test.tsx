// TerminalPanel.test.tsx: Ctrl+` opens the terminal with the keyboard in it, the shell keeps
// its keys (Windows and Linux rules: jsdom names no platform), the terminal stays while
// hidden, and Ctrl+` leaves it. xterm.js itself needs layout, so the e2e test drives it.

import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { strings } from '../strings';
import { renderWindow } from '../test/renderWindow';
import { TERMINAL_HOST_ID } from './keyboard';

// xterm.js needs layout and a canvas, which jsdom lacks: here it never finishes loading.
vi.mock('./session', () => ({ openTerminal: () => new Promise(() => {}) }));

const host = () => document.getElementById(TERMINAL_HOST_ID);

describe('TerminalPanel', () => {
  it('opens on Ctrl+`, keeps the shell keys, stays while hidden, and Ctrl+` leaves', async () => {
    const { controller, user } = await renderWindow();
    expect(host()).toBeNull();
    await user.keyboard('{Control>}`{/Control}');
    expect(controller.app.get()).toMatchObject({ panel: 'terminal', panelOpen: true });
    await waitFor(() => expect(document.activeElement).toBe(host()));

    const panel = screen.getByRole('tabpanel', { name: strings.panel.terminal });
    const select = within(panel).getByRole('combobox', { name: strings.terminal.shell });
    await waitFor(() =>
      expect(
        within(select)
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual([
        strings.terminal.loginShell(strings.terminal.preview.shell),
        strings.terminal.preview.shell,
      ]),
    );

    // Ctrl+K (the palette elsewhere) and Escape (back to the code elsewhere) are the shell's.
    await user.keyboard('{Control>}k{/Control}{Escape}');
    expect(controller.app.get().sheet).toBeNull();
    expect(document.activeElement).toBe(host());

    // Another panel tab, or a collapsed panel, only hides the terminal.
    const shown = host();
    act(() => controller.showPanel('console'));
    expect(host()).toBe(shown);
    expect(panel.hidden).toBe(true);
    act(() => controller.showPanel('terminal'));
    expect(panel.hidden).toBe(false);

    host()?.focus();
    await user.keyboard('{Control>}`{/Control}');
    expect(controller.app.get().panelOpen).toBe(false);
    expect(document.activeElement?.closest('.cm-editor')).not.toBeNull();
    expect(host()).toBe(shown);
  });

  it('leaves the palette shortcut to the app inside the terminal', async () => {
    const { controller, user } = await renderWindow();
    await user.keyboard('{Control>}`{/Control}');
    await waitFor(() => expect(document.activeElement).toBe(host()));
    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    expect(controller.app.get().sheet).toBe('palette');
  });

  it('keeps a shell chosen in the toolbar as the setting', async () => {
    const { controller, user } = await renderWindow();
    act(() => controller.showPanel('terminal'));
    const select = screen.getByRole('combobox', { name: strings.terminal.shell });
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(2));
    await user.selectOptions(select, 'preview');
    expect(controller.settings.get()['terminal.shell']).toBe('preview');
    expect((select as HTMLSelectElement).value).toBe('preview');
  });
});
