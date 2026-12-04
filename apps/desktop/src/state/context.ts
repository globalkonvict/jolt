// context.ts: hands the window's controller to every component.
//
// Why it exists: the controller is created once in main.tsx; components read
// it from React context instead of importing a module-level singleton, so tests
// can give each render its own controller and fake backend.
// Talks to: `controller.ts`.

import { createContext, useContext } from 'react';
import type { Controller } from './controller';

/** The window's controller. Provided by main.tsx (and by tests). */
export const ControllerContext = createContext<Controller | null>(null);

/** The window's controller. Throws outside a provider, which is a bug in the caller. */
export function useController(): Controller {
  const controller = useContext(ControllerContext);
  if (!controller) throw new Error('useController needs a ControllerContext provider');
  return controller;
}
