// main.tsx: starts the app: backend, stored state, controller, theme, first render.
//
// Why it exists: the one place that wires the window together. In the Tauri
// window the backend is the real engine; in a browser (`pnpm dev:web`) it is
// the recorded preview, and `?snippet=<name>` opens one of the recordings.
// The last session comes back from session.json; changes are saved as they happen.
// Talks to: `theme`, `ipc`, `state/persist`, `state/controller`, `App`.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import welcome from '../fixtures/snippets/welcome.ts?raw';
import { App } from './App';
import { applyCodeFont } from './editor/settings';
import { loadIpc } from './ipc';
import { ControllerContext } from './state/context';
import { createController } from './state/controller';
import { autosave, loadStored } from './state/persist';
import { newTab } from './state/session';
import { PRODUCT_NAME, strings } from './strings';
import './styles/global.css';
import { followSystem } from './theme/theme';
import { startThemes } from './theme/themes';

async function start() {
  // The system's colours until the chosen theme is known, so the first paint is not blank.
  const stopEarly = followSystem();
  document.title = PRODUCT_NAME;
  const ipc = await loadIpc();
  const stored = await loadStored(ipc);
  const snippet = new URLSearchParams(window.location.search).get('snippet');
  // `?snippet=<name>` opens one recording in the preview, for screenshots and Playwright.
  const recorded =
    ipc.kind === 'preview' && snippet
      ? ((await import('./ipc/preview')).recordedCode(snippet) ?? welcome)
      : null;
  const session =
    recorded === null && stored.session
      ? stored.session
      : { tabs: [newTab('scratch', 'scratch.ts', recorded ?? welcome)], activeId: 'scratch' };
  const controller = createController(ipc, session, {
    settings: stored.settings,
    globalEnv: stored.globalEnv,
  });
  if (stored.notice) controller.app.update((s) => ({ ...s, notice: stored.notice }));
  // A first start says plainly what running code here means (BUILD_BRIEF section 4.4).
  if (recorded === null && !stored.session) {
    controller.app.update((s) => ({ ...s, info: strings.firstRun(PRODUCT_NAME) }));
  }
  stopEarly();
  const themes = startThemes(ipc, controller.settings);
  applyCodeFont(controller.settings.get());
  controller.settings.subscribe(() => applyCodeFont(controller.settings.get()));
  const stopSaving = autosave(ipc, controller, stored.extraSettings, stored.unreadable);
  window.addEventListener('pagehide', stopSaving);
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <ControllerContext.Provider value={controller}>
        <App themes={themes} />
      </ControllerContext.Provider>
    </StrictMode>,
  );
  await controller.init();
  // `JOLT_MEASURE` (ADR 0028): timings for scripts/measure. The module loads only then.
  if (ipc.kind === 'desktop') {
    const { invoke } = await import('@tauri-apps/api/core');
    if (await invoke<boolean>('measuring')) void (await import('./measure')).measure();
  }
}

void start();
