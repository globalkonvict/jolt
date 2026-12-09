// Sheets.test.tsx: the palette, theme picker, snippets and environment sheets, driven by keyboard and pointer.

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { renderWindow } from '../test/renderWindow';
import { THEMES } from '../theme/theme';

describe('sheets', () => {
  it('the palette runs a command found by its initials', async () => {
    const { controller, user } = await renderWindow();
    act(() => controller.openSheet('palette'));
    const input = screen.getByRole('combobox', { name: strings.palette.title });
    await user.type(input, 'nt');
    expect(screen.getByRole('option', { name: /New tab/ })).toBeTruthy();
    await user.keyboard('{Enter}');
    expect(controller.app.get().tabs.map((t) => t.filename)).toEqual([
      'scratch.ts',
      'scratch-2.ts',
    ]);
    expect(controller.app.get().sheet).toBeNull();
    act(() => controller.openSheet('palette'));
    await user.type(screen.getByRole('combobox', { name: strings.palette.title }), 'zzzz');
    expect(screen.getByText(strings.palette.none('zzzz'))).toBeTruthy();
  });

  it('the status-line button opens the palette, which finds commands by their shortcuts', async () => {
    const { controller, user } = await renderWindow();
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${strings.palette.button}`) }),
    );
    const input = screen.getByRole('combobox', { name: strings.palette.title });
    await user.type(input, 'cmd s');
    // In the listbox: the runtime menu's options are options too.
    const list = () => within(screen.getByRole('listbox'));
    expect(
      list()
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([expect.stringMatching(/^Save/)]);
    await user.clear(input);
    await user.type(input, 'ctrl+shift+p');
    // Every shortcut a command has, not only the first (jsdom is not macOS).
    expect(list().getByRole('option').textContent).toContain('Ctrl+Shift+P  Ctrl+K');
    await user.keyboard('{Enter}');
    expect(controller.app.get().sheet).toBeNull();
  });

  it('the theme picker previews each theme, keeps one on Enter and restores on close', async () => {
    const { controller, user } = await renderWindow();
    const ground = () => document.documentElement.style.getPropertyValue('--color-ground');
    const before = ground();
    act(() => controller.openSheet('palette'));
    await user.type(screen.getByRole('combobox', { name: strings.palette.title }), 'change theme');
    await user.keyboard('{Enter}');
    // The chosen theme (system, by default) is marked and active.
    const active = within(screen.getByRole('listbox')).getByRole('option', { selected: true });
    expect(active.textContent).toContain(strings.themes.system);
    expect(active.textContent).toContain(strings.palette.current);
    // A browser's showModal moves focus into the sheet; jsdom's stand-in does not.
    screen.getByRole('combobox', { name: strings.palette.themeLabel }).focus();
    await user.keyboard('{ArrowDown}');
    expect(ground()).toBe(THEMES.dark.colors.ground);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(controller.app.get().sheet).toBeNull();
    expect(ground()).toBe(before);
    expect(controller.settings.get()['appearance.theme']).toBe('system');

    act(() => controller.openSheet('themes'));
    screen.getByRole('combobox', { name: strings.palette.themeLabel }).focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(controller.settings.get()['appearance.theme']).toBe('light');
    expect(ground()).toBe(THEMES.light.colors.ground);
  });

  it('saves a snippet, opens it in a new tab, and deletes it only on a second, separate click', async () => {
    const { controller, user } = await renderWindow(undefined, "'hello'\n");
    act(() => controller.openSheet('saveSnippet'));
    const name = screen.getByRole('textbox', {
      name: new RegExp(`^${strings.snippets.name}`),
    }) as HTMLInputElement;
    // The part before the extension is selected, ready to type over.
    expect([name.selectionStart, name.selectionEnd]).toEqual([0, 'scratch'.length]);
    await user.keyboard('greeting{Enter}');
    await waitFor(() =>
      expect(controller.app.get().info).toBe(strings.snippets.saved('greeting.ts')),
    );

    act(() => controller.openSheet('snippets'));
    const option = await screen.findByRole('option', { name: 'greeting.ts' });
    expect(option.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('region', { name: strings.snippets.preview }).textContent).toContain(
      "'hello'",
    );
    await user.click(screen.getByRole('button', { name: strings.snippets.open }));
    expect(controller.app.get().tabs.at(-1)?.filename).toBe('greeting.ts');

    act(() => controller.openSheet('snippets'));
    await screen.findByRole('option', { name: 'greeting.ts' });
    await user.dblClick(screen.getByRole('button', { name: strings.snippets.delete }));
    expect(screen.getByRole('option', { name: 'greeting.ts' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: strings.snippets.delete }));
    await user.click(
      screen.getByRole('button', { name: strings.snippets.confirmDelete('greeting.ts') }),
    );
    expect(await screen.findByText(strings.snippets.none)).toBeTruthy();
    // With nothing to act on, only Import is offered.
    expect(screen.queryByRole('button', { name: strings.snippets.open })).toBeNull();
  });

  it('the environment sheet quotes a bad line and keeps unsaved text on a click outside', async () => {
    const { controller, user } = await renderWindow();
    act(() => controller.openSheet('env'));
    const text = screen.getByRole('textbox', {
      name: new RegExp(`^${strings.envSheet.variables}`),
    });
    await user.type(text, 'API=1{Enter}not a variable');
    expect(screen.getByText(strings.envSheet.badLines([2], 'not a variable'))).toBeTruthy();
    expect(screen.getByRole('button', { name: strings.sheet.save })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(controller.app.get().sheet).toBe('env');
    await user.clear(text);
    await user.type(text, 'API=1');
    await user.click(screen.getByRole('button', { name: strings.sheet.save }));
    expect(controller.app.get().tabs[0].env).toEqual([['API', '1']]);
    expect(controller.app.get().sheet).toBeNull();
  });
});
