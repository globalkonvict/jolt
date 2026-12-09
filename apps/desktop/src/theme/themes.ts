// themes.ts: the theme list (system, the built-in themes, and the user's theme
// files and folders) and applying the chosen one.
//
// Why it exists: BUILD_BRIEF section 3.2: a theme is one JSON file, and users
// drop theme files into a folder. A user theme is laid over the built-in theme
// it `extends`, or the one of its kind, so it may set only the tokens it
// changes. A theme folder (`<name>/theme.json`) may also bring font files,
// loaded when the theme is chosen (ADR 0031). Colour values must be plain
// colours: a `url(...)` would make the window fetch from the network, so
// anything else is dropped. Font files are read through IPC, never by URL.
// The "Glow brightness" setting is applied here too, as `--glow-amount`.
// Talks to: `theme.ts` (applying tokens), `ipc.userThemes`, `ipc.themeFont`,
// the settings store.

import type { Ipc } from '../ipc';
import type { Settings } from '../settings/registry';
import { createStore, type Store } from '../state/store';
import { strings } from '../strings';
import {
  applyTheme,
  cleanFamily,
  followSystem,
  THEMES,
  type Theme,
  type ThemeFontFile,
  type ThemeFonts,
} from './theme';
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

const FONT_FILE = /^[^/\\]+\.(woff2|woff|ttf|otf)$/i;

/** One entry of `fonts.files`, or null when it is not usable. */
function fontFile(value: unknown, folder: string): ThemeFontFile | null {
  if (typeof value !== 'object' || value === null) return null;
  const { family, file, weight, style } = value as Record<string, unknown>;
  const name = typeof family === 'string' ? cleanFamily(family) : '';
  if (name === '' || typeof file !== 'string' || !FONT_FILE.test(file) || file.startsWith('.'))
    return null;
  if (weight !== undefined && !/^\d{3}$/.test(String(weight))) return null;
  if (style !== undefined && style !== 'normal' && style !== 'italic') return null;
  return {
    family: name,
    path: `${folder}/${file}`,
    weight: weight === undefined ? '400' : String(weight),
    style: style ?? 'normal',
  };
}

/**
 * A theme's `fonts`, or why they cannot be used. Files are allowed only in a theme folder.
 * @param value the `fonts` value
 * @param folder the theme's folder in the themes folder, or null for a lone file
 */
function themeFonts(value: unknown, folder: string | null): ThemeFonts | string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return strings.themes.badFonts;
  const { code, ui, files } = value as Record<string, unknown>;
  if (
    (code !== undefined && typeof code !== 'string') ||
    (ui !== undefined && typeof ui !== 'string')
  )
    return strings.themes.badFonts;
  const fonts: ThemeFonts = { code, ui };
  if (files === undefined) return fonts;
  if (folder === null) return strings.themes.fontsNeedFolder;
  if (!Array.isArray(files)) return strings.themes.badFonts;
  const parsed = files.map((f) => fontFile(f, folder));
  if (parsed.some((f) => f === null)) return strings.themes.badFonts;
  return { ...fonts, files: parsed as ThemeFontFile[] };
}

/**
 * Reads a user theme file and lays it over the built-in theme it `extends`,
 * or the one of its kind. Returns the theme, or why it cannot be used.
 * @param text the file's text
 * @param fileName the file's name, the fallback name of a VS Code theme;
 *   `<folder>/theme.json` for a theme folder, which may bring font files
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
  const extended = data.extends;
  if (extended !== undefined && !(typeof extended === 'string' && Object.hasOwn(THEMES, extended)))
    return strings.themes.badExtends(Object.keys(THEMES));
  const kind =
    data.kind ??
    (extended === undefined ? undefined : THEMES[extended as keyof typeof THEMES].kind);
  if (kind !== 'dark' && kind !== 'light') return strings.themes.badKind;
  const colors = colours(data.colors);
  const syntax = colours(data.syntax);
  if (colors === null || syntax === null) return strings.themes.badColours;
  const folder = fileName?.includes('/') ? fileName.slice(0, fileName.lastIndexOf('/')) : null;
  const fonts = themeFonts(data.fonts, folder);
  if (typeof fonts === 'string') return fonts;
  const base: Theme = THEMES[(extended ?? kind) as keyof typeof THEMES];
  return {
    name: data.name.trim(),
    kind,
    colors: { ...base.colors, ...colors },
    syntax: { ...base.syntax, ...syntax },
    fonts: { ...base.fonts, ...fonts },
  };
}

/** The built-in choices. */
function builtIn(): ThemeOption[] {
  return [
    { id: 'system', name: strings.themes.system, theme: null },
    ...Object.entries(THEMES).map(([id, theme]) => ({ id, name: theme.name, theme })),
  ];
}

/** The theme list, and applying the chosen theme whenever the setting changes. */
export interface Themes {
  /** The list. */
  state: Store<ThemesState>;
  /** Reads the themes folder again and re-applies the chosen theme. */
  reload(): Promise<void>;
  /**
   * Shows a theme without choosing it, as the theme picker moves through its list.
   * @param id an option's id; null shows the chosen theme again
   */
  preview(id: string | null): void;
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
  /** Font files added to the document, by path, so each is read once. */
  const faces = new Map<string, FontFace>();

  // The theme applies at once; its fonts swap in as they load, like any web font.
  const loadFonts = async (files: ThemeFontFile[]) => {
    // jsdom (the unit tests) has no FontFace.
    if (typeof FontFace === 'undefined') return;
    for (const file of files) {
      if (faces.has(file.path)) continue;
      try {
        const bytes = await ipc.themeFont(file.path);
        const { weight, style } = file;
        const face = await new FontFace(file.family, bytes, { weight, style }).load();
        faces.set(file.path, face);
        document.fonts.add(face);
      } catch {
        const problem = { file: file.path, message: strings.themes.fontFailed };
        state.update((s) => ({ ...s, problems: [...s.problems, problem] }));
      }
    }
  };

  const show = (id: string) => {
    const option = state.get().options.find((o) => o.id === id);
    stopFollowing?.();
    stopFollowing = null;
    // An unknown id (a theme file since removed) falls back to the system's.
    if (option?.theme) {
      applyTheme(option.theme);
      void loadFonts(option.theme.fonts?.files ?? []);
    } else stopFollowing = followSystem();
  };

  const apply = () => {
    // Scales the theme's glow behind code (`--code-glow` in global.css), for any theme.
    document.documentElement.style.setProperty(
      '--glow-amount',
      `${settings.get()['appearance.glow']}%`,
    );
    const id = settings.get()['appearance.theme'];
    const key = `${id}:${state.get().options.length}`;
    if (key === applied) return;
    applied = key;
    show(id);
  };

  const preview = (id: string | null) => {
    // Whatever shows now, the next apply shows the chosen theme again.
    applied = '';
    if (id === null) apply();
    else show(id);
  };

  const reload = async () => {
    const files = await ipc.userThemes().catch(() => []);
    // A font file may have changed on disk, so the chosen theme reads its fonts again.
    for (const face of faces.values()) document.fonts.delete(face);
    faces.clear();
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
  return { state, reload, preview };
}
