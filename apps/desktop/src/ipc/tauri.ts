// tauri.ts: the `Ipc` implementation for the desktop app.
//
// Why it exists: in the Tauri window, each method is one command in
// `apps/desktop/src-tauri/src/main.rs`. A fresh channel per run carries that
// run's events, so events from different runs never mix.
// Talks to: Tauri's `invoke` and `Channel`.

import type { Event } from '@jolt/protocol';
import type { Installed, RunStart } from '@jolt/protocol/ipc';
import { Channel, invoke } from '@tauri-apps/api/core';
import type { Ipc } from './types';

/** The desktop implementation of {@link Ipc}. */
export const tauriIpc: Ipc = {
  kind: 'desktop',
  runtimes: () => invoke<Installed[]>('runtimes'),
  run(spec, onEvent) {
    const events = new Channel<Event>();
    events.onmessage = onEvent;
    return invoke<RunStart>('run', { spec, events });
  },
  stop: (tab) => invoke('stop', { tab }),
  expand: (tab, runId, handle) => invoke('expand', { tab, runId, handle }),
  closeTab: (tab) => invoke('close_tab', { tab }),
};
