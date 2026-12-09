// SettingsPage.test.tsx: settings are found, changed and left from the keyboard.

import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { renderWindow } from '../test/renderWindow';

describe('SettingsPage', () => {
  it('finds every row, toggles by label, keeps an invalid number, and Escape clears then leaves', async () => {
    const { controller, user } = await renderWindow();
    act(() => controller.showScreen('settings'));
    const search = screen.getByRole('searchbox', { name: strings.settings.search });
    expect(document.activeElement).toBe(search);

    // Other words for a setting, and rows that act, are found too.
    await user.type(search, 'dark');
    expect(screen.getByRole('combobox', { name: 'Theme' })).toBeTruthy();
    await user.clear(search);
    await user.type(search, 'scan');
    expect(screen.getByRole('button', { name: strings.settings.scanAgain })).toBeTruthy();
    await user.clear(search);
    await user.type(search, 'nothing like this');
    expect(screen.getByText(strings.settings.noMatch('nothing like this'))).toBeTruthy();

    await user.clear(search);
    await user.type(search, 'wrap');
    await user.click(screen.getByText('Wrap long lines'));
    expect(controller.settings.get()['editor.wordWrap']).toBe(true);

    await user.clear(search);
    await user.type(search, 'font size');
    const size = screen.getByRole('spinbutton', { name: 'Code font size' });
    await user.clear(size);
    await user.type(size, '99{Enter}');
    expect(screen.getByRole('alert').textContent).toBe(strings.settings.range(10, 28));
    expect((size as HTMLInputElement).value).toBe('99');
    expect(controller.settings.get()['editor.fontSize']).toBe(14);
    await user.clear(size);
    await user.type(size, '16{Enter}');
    expect(controller.settings.get()['editor.fontSize']).toBe(16);

    await user.click(search);
    await user.keyboard('{Escape}');
    expect((search as HTMLInputElement).value).toBe('');
    expect(controller.app.get().screen).toBe('settings');
    await user.keyboard('{Escape}');
    // Back to the code, like switching tabs: the Settings tab stays open.
    expect(controller.app.get()).toMatchObject({ screen: 'workspace', settingsOpen: true });
  });

  it('has a Terminal section whose shell setting lists the detected shells', async () => {
    const { controller, user } = await renderWindow();
    act(() => controller.showScreen('settings'));
    const section = screen.getByRole('region', { name: strings.settings.sections.terminal });
    const shell = within(section).getByRole('combobox', { name: 'Shell' });
    await waitFor(() =>
      expect(
        within(shell)
          .getAllByRole('option')
          .map((o) => o.getAttribute('value')),
      ).toEqual(['', 'preview']),
    );
    await user.selectOptions(shell, 'preview');
    expect(controller.settings.get()['terminal.shell']).toBe('preview');
    await user.selectOptions(
      within(section).getByRole('combobox', { name: 'Terminal cursor shape' }),
      'bar',
    );
    expect(controller.settings.get()['terminal.cursorStyle']).toBe('bar');
    await user.click(within(section).getByText('Terminal screen reader support'));
    expect(controller.settings.get()['terminal.screenReader']).toBe(true);
  });

  it('lists the detected runtimes with their full paths', async () => {
    const { controller } = await renderWindow();
    act(() => controller.showScreen('settings'));
    const list = screen.getByRole('list', { name: strings.settings.detected });
    expect(list.textContent).toContain('/usr/bin/node');
    expect(screen.getByRole('button', { name: strings.settings.scanAgain })).toBeTruthy();
  });
});
