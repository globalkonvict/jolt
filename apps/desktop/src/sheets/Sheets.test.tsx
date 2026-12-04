// Sheets.test.tsx: the palette, snippets and environment sheets, driven by keyboard and pointer.

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { renderWindow } from '../test/renderWindow';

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
