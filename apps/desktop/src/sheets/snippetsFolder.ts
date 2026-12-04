// snippetsFolder.ts: where snippets live: the setting, or the default folder.
//
// Why it exists: the snippets sheets and the settings page all need the one
// folder, and an empty setting means "the default" (ADR 0021).
// Talks to: the controller's settings and `ipc.appPaths`.

import type { Controller } from '../state/controller';

/** The snippets folder in use. */
export async function snippetsFolder(controller: Controller): Promise<string> {
  const chosen = controller.settings.get()['advanced.snippetsFolder'].trim();
  return chosen !== '' ? chosen : (await controller.ipc.appPaths()).snippets;
}
