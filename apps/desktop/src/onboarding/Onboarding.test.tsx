// Onboarding.test.tsx: while no runtime is found, the hidden workspace ignores commands.

import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IS_MAC } from '../commands/keys';
import { renderWindow } from '../test/renderWindow';

describe('onboarding', () => {
  it('ignores shortcuts that would open the palette, settings or close the tab behind it', async () => {
    const { controller, user } = await renderWindow([]);
    expect(controller.app.get().screen).toBe('onboarding');
    const mod = IS_MAC ? 'Meta' : 'Control';
    for (const key of ['k', ',', 'w']) {
      await act(() => user.keyboard(`{${mod}>}${key}{/${mod}}`));
    }
    const { sheet, screen, tabs } = controller.app.get();
    expect({ sheet, screen, tabs: tabs.length }).toEqual({
      sheet: null,
      screen: 'onboarding',
      tabs: 1,
    });
  });
});
