// main.tsx: starts the app: theme, backend, controller, first render.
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
import { loadIpc } from './ipc';
import { ControllerContext } from './state/context';
import { createController } from './state/controller';
import { autosave, loadStored } from './state/persist';
import { newTab } from './state/session';
import { PRODUCT_NAME } from './strings';
import './styles/global.css';
import { followSystem } from './theme/theme';

async function start() {
  followSystem();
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
  const stopSaving = autosave(ipc, controller, stored.extraSettings);
  window.addEventListener('pagehide', stopSaving);
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <ControllerContext.Provider value={controller}>
        <App />
      </ControllerContext.Provider>
    </StrictMode>,
  );
  await controller.init();
}

void start();
