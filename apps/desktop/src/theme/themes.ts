// themes.ts: the theme list (system, dark, light, and the user's theme files)
// and applying the chosen one.
//
// Why it exists: BUILD_BRIEF section 3.2: a theme is one JSON file, and users
// drop theme files into a folder. A user theme names its kind (dark or light)
// and is laid over the built-in theme of that kind, so it may set only the
// tokens it changes. Values must be plain colours: a `url(...)` would make the
// window fetch from the network, so anything else is dropped.
// Talks to: `theme.ts` (applying tokens), `ipc.userThemes`, the settings store.

import type { Ipc } from '../ipc';
import type { Settings } from '../settings/registry';
import { createStore, type Store } from '../state/store';
import { strings } from '../strings';
import { applyTheme, followSystem, THEMES, type Theme } from './theme';
import { convertVscodeTheme, isVscodeTheme, parseTolerantJson } from './vscode';

/** A theme that can be chosen in settings. */
export interface ThemeOption {
  /** Stored in `appearance.theme`: `system`, `dark`, `light`, or `user:<file>`. */
  id: string;
  /** Name shown in settings. */
  name: string;
  /** The theme; null for `system`, which follows the computer. */
  theme: Theme | null;
}

/** User theme files that could not be used, with why. */
export interface ThemeProblem {
  /** The file name. */
  file: string;
  /** What is wrong, in words for the settings page. */
  message: string;
}

/** The theme list and what was wrong with any user theme. */
export interface ThemesState {
  /** Built-in themes first, then the user's, by name. */
  options: ThemeOption[];
  /** User theme files that were skipped. */
  problems: ThemeProblem[];
}

const COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([-\d.%\s,/a-z]*\))$/i;

function colours(value: unknown): Record<string, string> | null {
  if (value === undefined) return {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [name, colour] of Object.entries(value)) {
    if (
      typeof colour === 'string' &&
      COLOR.test(colour.trim()) &&
      /^[a-z][a-z0-9-]*$/i.test(name)
    ) {
      out[name] = colour.trim();
    }
  }
  return out;
}

/**
 * Reads a user theme file and lays it over the built-in theme of its kind.
 * Returns the theme, or why it cannot be used.
 * @param text the file's text
 * @param fileName the file's name, the fallback name of a VS Code theme
 */
export function parseUserTheme(text: string, fileName?: string): Theme | string {
  let file: unknown;
  try {
    file = parseTolerantJson(text);
  } catch {
    return strings.themes.notJson;
  }
  let data = (typeof file === 'object' && file !== null ? file : {}) as Record<string, unknown>;
  if (isVscodeTheme(data)) {
    const converted = convertVscodeTheme(data, fileName);
    if (typeof converted === 'string') return converted;
    data = { ...converted };
  }
  if (typeof data.name !== 'string' || data.name.trim() === '') return strings.themes.noName;
  if (data.kind !== 'dark' && data.kind !== 'light') return strings.themes.badKind;
  const colors = colours(data.colors);
  const syntax = colours(data.syntax);
  if (colors === null || syntax === null) return strings.themes.badColours;
  const base = THEMES[data.kind];
  return {
    name: data.name.trim(),
    kind: data.kind,
    colors: { ...base.colors, ...colors },
    syntax: { ...base.syntax, ...syntax },
  };
}

/** The built-in choices. */
function builtIn(): ThemeOption[] {
  return [
    { id: 'system', name: strings.themes.system, theme: null },
    { id: 'dark', name: THEMES.dark.name, theme: THEMES.dark },
    { id: 'light', name: THEMES.light.name, theme: THEMES.light },
  ];
}

/** The theme list, and applying the chosen theme whenever the setting changes. */
export interface Themes {
  /** The list. */
  state: Store<ThemesState>;
  /** Reads the themes folder again and re-applies the chosen theme. */
  reload(): Promise<void>;
}

/**
 * Loads the user's themes and keeps the window in the chosen theme.
 * @param ipc reads the themes folder
 * @param settings holds `appearance.theme`
 */
export function startThemes(ipc: Ipc, settings: Store<Settings>): Themes {
  const state = createStore<ThemesState>({ options: builtIn(), problems: [] });
  let stopFollowing: (() => void) | null = null;
  let applied = '';

  const apply = () => {
    const id = settings.get()['appearance.theme'];
    const option = state.get().options.find((o) => o.id === id);
    const key = `${id}:${state.get().options.length}`;
    if (key === applied) return;
    applied = key;
    stopFollowing?.();
    stopFollowing = null;
    // An unknown id (a theme file since removed) falls back to the system's.
    if (option?.theme) applyTheme(option.theme);
    else stopFollowing = followSystem();
  };

  const reload = async () => {
    const files = await ipc.userThemes().catch(() => []);
    const user: ThemeOption[] = [];
    const problems: ThemeProblem[] = [];
    for (const { file, text } of files) {
      const parsed = parseUserTheme(text, file);
      if (typeof parsed === 'string') problems.push({ file, message: parsed });
      else user.push({ id: `user:${file}`, name: parsed.name, theme: parsed });
    }
    user.sort((a, b) => a.name.localeCompare(b.name));
    state.update(() => ({ options: [...builtIn(), ...user], problems }));
    applied = '';
    apply();
  };

  apply();
  settings.subscribe(apply);
  void reload();
  return { state, reload };
}
