// keyboard.test.ts: inside the terminal the shell keeps its keys; the toggle opens, focuses and leaves.

import { afterEach, describe, expect, it } from 'vitest';
import { createController } from '../state/controller';
import { newTab } from '../state/session';
import { fakeIpc } from '../test/fakeIpc';
import {
  appKeyInTerminal,
  inShell,
  TERMINAL_HOST_ID,
  TERMINAL_KEY,
  TERMINAL_PANEL_ID,
  toggleTerminal,
} from './keyboard';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('appKeyInTerminal', () => {
  it('leaves the toggle and the palette to the app everywhere', () => {
    for (const mac of [true, false]) {
      expect(appKeyInTerminal(TERMINAL_KEY, mac)).toBe(true);
      expect(appKeyInTerminal('Mod-Shift-p', mac)).toBe(true);
    }
  });

  it('gives the shell its Ctrl keys on Windows and Linux, where Mod is Ctrl', () => {
    for (const key of ['Mod-w', 'Mod-k', 'Mod-r', 'Mod-o', 'Mod-j', 'Mod-Enter', 'Ctrl-Tab']) {
      expect(appKeyInTerminal(key, false)).toBe(false);
    }
    expect(appKeyInTerminal('F1', false)).toBe(false);
  });

  it('keeps Cmd shortcuts for the app on macOS, since a shell never gets Cmd', () => {
    for (const key of ['Mod-w', 'Mod-k', 'Mod-Enter', 'Mod-,', 'Mod--']) {
      expect(appKeyInTerminal(key, true)).toBe(true);
    }
    expect(appKeyInTerminal('Ctrl-Tab', true)).toBe(false);
    expect(appKeyInTerminal('F2', true)).toBe(false);
  });
});

describe('toggleTerminal', () => {
  const setup = () => {
    const controller = createController(fakeIpc(), {
      tabs: [newTab('t1', 'scratch.ts', '')],
      activeId: 't1',
    });
    document.body.innerHTML = `<div id="${TERMINAL_PANEL_ID}"><div id="${TERMINAL_HOST_ID}" tabindex="-1"></div></div><input id="code">`;
    const host = document.getElementById(TERMINAL_HOST_ID) as HTMLElement;
    const code = document.getElementById('code') as HTMLElement;
    // Stands in for the editor: only its `focus` is used.
    const view = { focus: () => code.focus() } as unknown as Parameters<typeof toggleTerminal>[1];
    return { controller, host, code, view };
  };
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  it('opens the panel on the terminal and puts the keyboard in it', async () => {
    const { controller, host, view } = setup();
    controller.showScreen('settings');
    toggleTerminal(controller, view);
    expect(controller.app.get()).toMatchObject({
      screen: 'workspace',
      panel: 'terminal',
      panelOpen: true,
    });
    await frame();
    expect(document.activeElement).toBe(host);
    expect(inShell(document.activeElement)).toBe(true);
  });

  it('only focuses the terminal when it shows without the keyboard', async () => {
    const { controller, host, code, view } = setup();
    controller.showPanel('terminal');
    code.focus();
    toggleTerminal(controller, view);
    expect(controller.app.get().panelOpen).toBe(true);
    await frame();
    expect(document.activeElement).toBe(host);
  });

  it('with the keyboard in the terminal, hides the panel and goes back to the code', () => {
    const { controller, host, code, view } = setup();
    controller.showPanel('terminal');
    host.focus();
    toggleTerminal(controller, view);
    expect(controller.app.get()).toMatchObject({ panel: 'terminal', panelOpen: false });
    expect(document.activeElement).toBe(code);
    expect(inShell(code)).toBe(false);
  });
});
