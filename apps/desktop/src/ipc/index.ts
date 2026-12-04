// index.ts: picks the `Ipc` implementation for where the app is running.
//
// Why it exists: the same UI runs in the Tauri window and in an ordinary
// browser (`pnpm dev:web`). Each implementation is loaded on demand, so the
// desktop build never ships the recorded fixtures.
// Talks to: `tauri.ts` or `preview.ts`.

import { isTauri } from '@tauri-apps/api/core';
import type { Ipc } from './types';

export type { Ipc } from './types';

/** Loads the desktop implementation inside Tauri, the recorded one elsewhere. */
export async function loadIpc(): Promise<Ipc> {
  if (isTauri()) return (await import('./tauri')).tauriIpc;
  return (await import('./preview')).createPreviewIpc();
}
