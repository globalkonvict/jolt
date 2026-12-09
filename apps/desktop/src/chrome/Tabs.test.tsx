// Tabs.test.tsx: the Settings tab in the strip, driven by keyboard and mouse.
//
// Why it exists: Settings opens in one tab of its own beside the code tabs.
// Opening it again shows that tab and gives it the keyboard; closing it, with
// its ×, Delete or Cmd/Ctrl+W, must never close the code tab under it.
// Talks to: the whole window, through `renderWindow`.

import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { renderWindow } from '../test/renderWindow';

const settingsTabs = () => screen.queryAllByRole('tab', { name: strings.settings.title });
const codeTab = () => screen.getByRole('tab', { name: 'scratch.ts' });
const search = () => screen.getByRole('searchbox', { name: strings.settings.search });

describe('the Settings tab', () => {
  it('opens once, and takes the keyboard when opened again', async () => {
    const { controller, user } = await renderWindow();
    expect(settingsTabs()).toHaveLength(0);
    await user.keyboard('{Control>},{/Control}');
    expect(settingsTabs()).toHaveLength(1);
    expect(settingsTabs()[0].getAttribute('aria-selected')).toBe('true');
    expect(codeTab().getAttribute('aria-selected')).toBe('false');
    expect(document.activeElement).toBe(search());

    // Shown already: still one tab, and focus goes back to its search.
    settingsTabs()[0].focus();
    await user.keyboard('{Control>},{/Control}');
    expect(settingsTabs()).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(search()));

    // A click on the code tab is switching tabs: Settings stays open, not selected.
    await user.click(codeTab());
    expect(controller.app.get().screen).toBe('workspace');
    expect(codeTab().getAttribute('aria-selected')).toBe('true');
    expect(settingsTabs()[0].getAttribute('aria-selected')).toBe('false');
    await user.keyboard('{Control>},{/Control}');
    expect(settingsTabs()).toHaveLength(1);
    expect(controller.app.get().screen).toBe('settings');
    await waitFor(() => expect(document.activeElement).toBe(search()));
  });

  it('moves with the code tabs on the arrow keys, Home and End, and Delete closes only it', async () => {
    const { controller, user } = await renderWindow();
    await user.keyboard('{Control>},{/Control}');
    settingsTabs()[0].focus();
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(document.activeElement).toBe(codeTab()));
    expect(controller.app.get().screen).toBe('workspace');
    // The tabs pattern keeps the keyboard in the strip: the page does not take it.
    await user.keyboard('{End}');
    await waitFor(() => expect(document.activeElement).toBe(settingsTabs()[0]));
    expect(controller.app.get().screen).toBe('settings');
    await user.keyboard('{Home}');
    await waitFor(() => expect(document.activeElement).toBe(codeTab()));
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(document.activeElement).toBe(settingsTabs()[0]));
    await user.keyboard('{Delete}');
    expect(settingsTabs()).toHaveLength(0);
    expect(controller.app.get()).toMatchObject({ screen: 'workspace', settingsOpen: false });
    await waitFor(() => expect(document.activeElement).toBe(codeTab()));
  });

  it('closes with Cmd/Ctrl+W while shown, and with its ×, and the code tab stays', async () => {
    const { controller, user } = await renderWindow();
    await user.keyboard('{Control>},{/Control}');
    await user.keyboard('{Control>}w{/Control}');
    expect(settingsTabs()).toHaveLength(0);
    expect(controller.app.get().tabs.map((t) => t.id)).toEqual(['t1']);
    expect(controller.app.get().screen).toBe('workspace');

    await user.keyboard('{Control>},{/Control}');
    await user.click(codeTab());
    await user.click(screen.getByTitle(strings.tabs.close(strings.settings.title)));
    expect(settingsTabs()).toHaveLength(0);
    expect(controller.app.get().tabs.map((t) => t.id)).toEqual(['t1']);
  });
});
