// renderWindow.tsx: renders the whole window on a hand-driven backend.
//
// Why it exists: the settings, sheet and onboarding tests drive the window the
// way a person would, through the controller and the keyboard. Test-only.
// Talks to: `App`, the controller, `fakeIpc`.

import type { Installed } from '@jolt/protocol/ipc';
import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../App';
import { ControllerContext } from '../state/context';
import { createController } from '../state/controller';
import { newTab } from '../state/session';
import { startThemes } from '../theme/themes';
import { runtime } from './build';
import { fakeIpc } from './fakeIpc';

/**
 * Renders the window with one tab and waits for the runtime scan.
 * @param runtimes what detection finds
 * @param code the tab's code
 */
export async function renderWindow(runtimes: Installed[] = [runtime()], code = '1 + 1\n') {
  const ipc = fakeIpc({ runtimes });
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
  return { ipc, controller, user: userEvent.setup() };
}
