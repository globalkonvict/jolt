// glow.test.ts: Toggle glow, Brighter glow and Dimmer glow change the "Glow brightness" setting.

import { describe, expect, it } from 'vitest';
import { COMMANDS, type CommandId } from '../commands/registry';
import { createController } from '../state/controller';
import { newTab } from '../state/session';
import { fakeIpc } from '../test/fakeIpc';

describe('glow commands', () => {
  // One controller for the whole story: Toggle glow remembers the brightness across commands.
  const tab = newTab('t1', 'scratch.ts', '');
  const controller = createController(fakeIpc(), { tabs: [tab], activeId: 't1' });
  const run = (id: CommandId) => COMMANDS[id].run({ controller, tab, view: null });
  const glow = () => controller.settings.get()['appearance.glow'];

  it('toggles off and back to the default when it was never changed', () => {
    expect(glow()).toBe(100);
    run('view.toggleGlow');
    expect(glow()).toBe(0);
    run('view.toggleGlow');
    expect(glow()).toBe(100);
  });

  it('steps by 10 and stops at 0 and 100', () => {
    run('view.brighterGlow');
    expect(glow()).toBe(100);
    for (let i = 0; i < 3; i++) run('view.dimmerGlow');
    expect(glow()).toBe(70);
    for (let i = 0; i < 9; i++) run('view.dimmerGlow');
    expect(glow()).toBe(0);
    run('view.brighterGlow');
    expect(glow()).toBe(10);
  });

  it('toggles back to the last brightness above 0', () => {
    controller.setSetting('appearance.glow', 40);
    run('view.toggleGlow');
    expect(glow()).toBe(0);
    run('view.toggleGlow');
    expect(glow()).toBe(40);
    // Dimmed to 0 a step at a time, it comes back at the last step that still glowed.
    for (let i = 0; i < 4; i++) run('view.dimmerGlow');
    run('view.toggleGlow');
    expect(glow()).toBe(10);
  });
});
