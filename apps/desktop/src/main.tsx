// main.tsx: starts the app: theme, backend, controller, first render.
//
// Why it exists: the one place that wires the window together. In the Tauri
// window the backend is the real engine; in a browser (`pnpm dev:web`) it is
// the recorded preview, and `?snippet=<name>` opens one of the recordings.
// Talks to: `theme`, `ipc`, `state/controller`, `App`.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import welcome from '../fixtures/snippets/welcome.ts?raw';
import { App } from './App';
import { loadIpc } from './ipc';
import { ControllerContext } from './state/context';
import { createController } from './state/controller';
import { PRODUCT_NAME } from './strings';
import './styles/global.css';
import { followSystem } from './theme/theme';

async function start() {
  followSystem();
  document.title = PRODUCT_NAME;
  const ipc = await loadIpc();
  let code = welcome;
  const snippet = new URLSearchParams(window.location.search).get('snippet');
  if (ipc.kind === 'preview' && snippet) {
    code = (await import('./ipc/preview')).recordedCode(snippet) ?? welcome;
  }
  const controller = createController(ipc, {
    tabs: [
      {
        id: 'scratch',
        title: 'scratch.ts',
        code,
        filename: 'scratch.ts',
        runtimeId: null,
        logpoints: [],
      },
    ],
    activeId: 'scratch',
  });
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
