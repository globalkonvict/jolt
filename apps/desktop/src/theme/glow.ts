// glow.ts: what the Toggle glow, Brighter glow and Dimmer glow commands do.
//
// Why it exists: the glow behind code in the neon themes is scaled by the
// "Glow brightness" setting (`appearance.glow`, ADR 0031). These commands
// change it from the palette or the View menu without opening Settings.
// Talks to: the settings store through the controller; `commands/registry.ts` runs these.

import { SETTINGS } from '../settings/registry';
import type { Controller } from '../state/controller';

const GLOW = SETTINGS['appearance.glow'];

// shortcut: remembered only when a glow command changes the value, so a glow set to 0 in
// Settings toggles back to the default; watch the settings store if people ask for more.
let lastLit: number = GLOW.default;

/** Sets the glow, first remembering the current brightness if it is lit. */
function setGlow(controller: Controller, value: number): void {
  const current = controller.settings.get()['appearance.glow'];
  if (current > 0) lastLit = current;
  controller.setSetting('appearance.glow', value);
}

/**
 * Turns the glow off, or back on at the last brightness it had (the default when unknown).
 * @param controller the window's state and actions
 */
export function toggleGlow(controller: Controller): void {
  setGlow(controller, controller.settings.get()['appearance.glow'] > 0 ? 0 : lastLit);
}

/**
 * Makes the glow one step brighter or dimmer, within the setting's limits.
 * @param controller the window's state and actions
 * @param direction 1 for brighter, -1 for dimmer
 */
export function stepGlow(controller: Controller, direction: 1 | -1): void {
  const current = controller.settings.get()['appearance.glow'];
  setGlow(controller, Math.min(GLOW.max, Math.max(GLOW.min, current + direction * GLOW.step)));
}
