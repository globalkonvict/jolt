// file.ts: reads and writes settings.json against the registry.
//
// Why it exists: settings.json is meant to be read and edited by hand (ADR
// 0021), so loading must survive anything in it. Bad JSON gives the defaults;
// a bad value gives that setting's default and a notice; keys the app does not
// know (from a newer version, or typed by hand) are kept and written back.
// Only values that differ from the default are saved, so the file stays short.
// Talks to: `registry.ts`. Used by the settings store.

import {
  defaults,
  isValid,
  SETTING_IDS,
  SETTINGS,
  type SettingId,
  type Settings,
} from './registry';

/** What loading settings.json found. */
export interface LoadedSettings {
  /** Every setting's value. */
  settings: Settings;
  /** Keys in the file the app does not know, kept as they were. */
  extra: Record<string, unknown>;
  /** Settings whose stored value was not valid and fell back to the default. */
  invalid: SettingId[];
  /** Whether the file could not be read as a JSON object at all. */
  unreadable: boolean;
}

/**
 * Reads settings.json text.
 * @param text the file's text, or null when it does not exist yet
 */
export function parseSettings(text: string | null): LoadedSettings {
  const result: LoadedSettings = {
    settings: defaults(),
    extra: {},
    invalid: [],
    unreadable: false,
  };
  if (text === null) return result;
  let stored: unknown;
  try {
    stored = JSON.parse(text);
  } catch {
    return { ...result, unreadable: true };
  }
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
    return { ...result, unreadable: true };
  }
  const values = result.settings as Record<string, unknown>;
  for (const [key, value] of Object.entries(stored)) {
    // Own keys only: `in` would also find `toString` and the rest of Object.prototype.
    if (!Object.hasOwn(SETTINGS, key)) result.extra[key] = value;
    else if (isValid(SETTINGS[key as SettingId], value)) values[key] = value;
    else result.invalid.push(key as SettingId);
  }
  return result;
}

/**
 * The settings.json text for `settings`: changed values in page order, then
 * the unknown keys, two-space indented with a final newline.
 * @param settings every setting's value
 * @param extra unknown keys to keep
 */
export function serializeSettings(settings: Settings, extra: Record<string, unknown> = {}): string {
  const changed: Record<string, unknown> = {};
  for (const id of SETTING_IDS) {
    if (settings[id] !== SETTINGS[id].default) changed[id] = settings[id];
  }
  return `${JSON.stringify({ ...changed, ...extra }, null, 2)}\n`;
}
