// tauri.ts: the `Ipc` implementation for the desktop app.
//
// Why it exists: in the Tauri window, each method is one command in
// `apps/desktop/src-tauri/src/main.rs`. A fresh channel per run carries that
// run's events, so events from different runs never mix.
// Talks to: Tauri's `invoke` and `Channel`.

import type { Event } from '@jolt/protocol';
import type {
  AppPaths,
  Installed,
  InstalledPackage,
  PackageHit,
  Progress,
  ProjectRuntime,
  RunStart,
  Shell,
  Snippet,
  TerminalEvent,
  UserTheme,
} from '@jolt/protocol/ipc';
import { Channel, invoke } from '@tauri-apps/api/core';
import type { Ipc } from './types';

/** The desktop implementation of {@link Ipc}. */
export const tauriIpc: Ipc = {
  kind: 'desktop',
  runtimes: (pinned) => invoke<Installed[]>('runtimes', { pinned }),
  run(spec, onEvent) {
    const events = new Channel<Event>();
    events.onmessage = onEvent;
    return invoke<RunStart>('run', { spec, events });
  },
  stop: (tab) => invoke('stop', { tab }),
  expand: (tab, runId, handle) => invoke('expand', { tab, runId, handle }),
  closeTab: (tab) => invoke('close_tab', { tab }),
  appPaths: () => invoke<AppPaths>('app_paths'),
  loadFile: (name) => invoke<string | null>('load_file', { name }),
  saveFile: (name, text) => invoke('save_file', { name, text }),
  userThemes: () => invoke<UserTheme[]>('user_themes'),
  themeFont: (path) => invoke<ArrayBuffer>('theme_font', { path }),
  snippets: (folder) => invoke<Snippet[]>('snippets', { folder }),
  saveSnippet: (folder, name, text) => invoke('save_snippet', { folder, name, text }),
  removeSnippet: (folder, name) => invoke('remove_snippet', { folder, name }),
  importSnippet: (folder) => invoke<string | null>('import_snippet', { folder }),
  exportSnippet: (folder, name) => invoke<boolean>('export_snippet', { folder, name }),
  pickFolder: () => invoke<string | null>('pick_folder'),
  pickEnvFile: () => invoke<string | null>('pick_env_file'),
  readEnvFile: (path) => invoke<string>('read_env_file', { path }),
  packages: () => invoke<InstalledPackage[]>('packages'),
  changePackages: (action, names, runScripts, runtime) =>
    invoke('change_packages', { action, names, runScripts, runtime }),
  searchPackages: (query) => invoke<PackageHit[]>('search_packages', { query }),
  formatCode: (code, filename, options, folder, useProject) =>
    invoke<string>('format_code', { code, filename, options, folder, useProject }),
  installNode(onProgress) {
    const progress = new Channel<Progress>();
    progress.onmessage = onProgress;
    return invoke<string>('install_node', { progress });
  },
  cancelInstall: () => invoke('cancel_install'),
  removeManaged: (path) => invoke('remove_managed', { path }),
  projectRuntime: (folder) =>
    invoke<[ProjectRuntime, Installed | null] | null>('project_runtime', { folder }),
  openLink: (url) => invoke('open_link', { url }),
  terminalShells: () => invoke<Shell[]>('terminal_shells'),
  terminalOpen(spec, onEvent) {
    const events = new Channel<TerminalEvent>();
    events.onmessage = onEvent;
    return invoke<number>('terminal_open', { spec, events });
  },
  terminalWrite: (id, data) => invoke('terminal_write', { id, data }),
  terminalResize: (id, cols, rows) => invoke('terminal_resize', { id, cols, rows }),
  terminalClose: (id) => invoke('terminal_close', { id }),
};
