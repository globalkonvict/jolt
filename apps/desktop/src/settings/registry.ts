// registry.ts: every setting, with its type, default, limits and section.
//
// Why it exists: BUILD_BRIEF section 7 makes "setting" an extension point: one
// entry here gives the stored value, the default, validation on load, the
// settings-page row and the generated reference page (ADR 0021). Labels and
// help text live in `strings.settings` under the same id, so the text stays in
// one module; the type of `strings.settings.items` makes sure none is missing.
// Talks to: `settings/file.ts` (load and save), the settings page, the reference test.

/** The settings page's sections, in order. */
export const SECTIONS = [
  'editor',
  'run',
  'formatting',
  'appearance',
  'runtimes',
  'packages',
  'terminal',
  'advanced',
] as const;

/** One section of the settings page. */
export type SectionId = (typeof SECTIONS)[number];

/** An on/off setting. */
export interface BooleanSetting {
  /** Where it appears. */
  section: SectionId;
  /** Shown as a checkbox. */
  kind: 'boolean';
  /** The value until the user changes it. */
  default: boolean;
}

/** A whole number within limits. */
export interface NumberSetting {
  /** Where it appears. */
  section: SectionId;
  /** Shown as a number field. */
  kind: 'number';
  /** The value until the user changes it. */
  default: number;
  /** Smallest allowed value. */
  min: number;
  /** Largest allowed value. */
  max: number;
  /** Arrow-key step in the field; 1 when left out. */
  step?: number;
}

/** One of a fixed list of values. */
export interface ChoiceSetting {
  /** Where it appears. */
  section: SectionId;
  /** Shown as a select. */
  kind: 'choice';
  /** The value until the user changes it. */
  default: string;
  /** The allowed values; their labels are in `strings.settings.options`. */
  options: readonly string[];
}

/** Free text, such as a path; empty means "use the default". */
export interface TextSetting {
  /** Where it appears. */
  section: SectionId;
  /** Shown as a text field. */
  kind: 'text';
  /** The value until the user changes it. */
  default: string;
}

/** Any setting. */
export type SettingDef = BooleanSetting | NumberSetting | ChoiceSetting | TextSetting;

/**
 * Every setting, in the order the settings page shows them. To add one, add an
 * entry here and its label in `strings.settings.items`, then run `pnpm reference`
 * in apps/desktop to update docs/reference/settings.md.
 */
export const SETTINGS = {
  'editor.fontFamily': { section: 'editor', kind: 'text', default: '' },
  'editor.fontSize': { section: 'editor', kind: 'number', default: 14, min: 10, max: 28 },
  'editor.tabWidth': { section: 'editor', kind: 'number', default: 2, min: 1, max: 8 },
  'editor.lineNumbers': { section: 'editor', kind: 'boolean', default: true },
  'editor.wordWrap': { section: 'editor', kind: 'boolean', default: false },
  'editor.autocomplete': { section: 'editor', kind: 'boolean', default: true },
  'editor.ligatures': { section: 'editor', kind: 'boolean', default: true },
  'editor.vim': { section: 'editor', kind: 'boolean', default: false },
  'run.mode': { section: 'run', kind: 'choice', default: 'live', options: ['live', 'manual'] },
  'run.debounceMs': {
    section: 'run',
    kind: 'number',
    default: 300,
    min: 0,
    max: 5_000,
    step: 50,
  },
  'run.timeoutMs': {
    section: 'run',
    kind: 'number',
    default: 5_000,
    min: 500,
    max: 600_000,
    step: 500,
  },
  'run.loopCap': { section: 'run', kind: 'number', default: 100, min: 1, max: 10_000 },
  'format.onSave': { section: 'formatting', kind: 'boolean', default: false },
  'format.useProjectFormatter': { section: 'formatting', kind: 'boolean', default: true },
  'format.indentWidth': { section: 'formatting', kind: 'number', default: 2, min: 1, max: 8 },
  'format.useTabs': { section: 'formatting', kind: 'boolean', default: false },
  'format.lineWidth': { section: 'formatting', kind: 'number', default: 100, min: 40, max: 200 },
  'format.semicolons': { section: 'formatting', kind: 'boolean', default: true },
  'format.singleQuotes': { section: 'formatting', kind: 'boolean', default: true },
  // User theme files add more values at run time, so this one is checked by `theme.ts`.
  'appearance.theme': { section: 'appearance', kind: 'text', default: 'system' },
  // Percent of the theme's own glow; 100 is the theme as designed, 0 the static look.
  'appearance.glow': {
    section: 'appearance',
    kind: 'number',
    default: 100,
    min: 0,
    max: 100,
    step: 10,
  },
  'runtimes.preferred': {
    section: 'runtimes',
    kind: 'choice',
    default: 'auto',
    options: ['auto', 'node', 'bun', 'deno'],
  },
  'runtimes.nodePath': { section: 'runtimes', kind: 'text', default: '' },
  'runtimes.bunPath': { section: 'runtimes', kind: 'text', default: '' },
  'runtimes.denoPath': { section: 'runtimes', kind: 'text', default: '' },
  // Deno's own permission flags (ADR 0024); every one is on, as ADR 0013 decided.
  'runtimes.denoRead': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoWrite': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoNet': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoEnv': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoRun': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoSys': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoFfi': { section: 'runtimes', kind: 'boolean', default: true },
  'runtimes.denoImport': { section: 'runtimes', kind: 'boolean', default: true },
  'packages.autoInstall': { section: 'packages', kind: 'boolean', default: false },
  'packages.runScripts': { section: 'packages', kind: 'boolean', default: false },
  // A detected shell's path, or empty for the login shell; the settings page lists the detected ones.
  'terminal.shell': { section: 'terminal', kind: 'text', default: '' },
  'terminal.fontSize': { section: 'terminal', kind: 'number', default: 13, min: 10, max: 28 },
  'terminal.cursorStyle': {
    section: 'terminal',
    kind: 'choice',
    default: 'block',
    options: ['block', 'bar', 'underline'],
  },
  // Off: a still cursor is calmer, and kinder to people who reduce motion.
  'terminal.cursorBlink': { section: 'terminal', kind: 'boolean', default: false },
  'terminal.scrollback': {
    section: 'terminal',
    kind: 'number',
    default: 5_000,
    min: 1_000,
    max: 50_000,
    step: 1_000,
  },
  'terminal.cwd': {
    section: 'terminal',
    kind: 'choice',
    default: 'folder',
    options: ['folder', 'home'],
  },
  // xterm.js's screen reader mode: an accessible copy of the output, read as it arrives.
  'terminal.screenReader': { section: 'terminal', kind: 'boolean', default: false },
  'advanced.snippetsFolder': { section: 'advanced', kind: 'text', default: '' },
} as const satisfies Record<string, SettingDef>;

/** Deno's permission switches, in the order `RunSpec.permissions` lists them (ADR 0024). */
export const DENO_PERMISSIONS = [
  'runtimes.denoRead',
  'runtimes.denoWrite',
  'runtimes.denoNet',
  'runtimes.denoEnv',
  'runtimes.denoRun',
  'runtimes.denoSys',
  'runtimes.denoFfi',
  'runtimes.denoImport',
] as const satisfies readonly (keyof typeof SETTINGS)[];

/** The id of a setting, such as `editor.fontSize`. */
export type SettingId = keyof typeof SETTINGS;

/** The value type a setting definition stores: boolean, number or string. */
type ValueOf<D> = D extends BooleanSetting ? boolean : D extends NumberSetting ? number : string;

/** Every setting's current value. */
export type Settings = { -readonly [K in SettingId]: ValueOf<(typeof SETTINGS)[K]> };

/** Every setting id, in page order. */
export const SETTING_IDS = Object.keys(SETTINGS) as SettingId[];

/** The defaults of every setting. */
export function defaults(): Settings {
  const values: Record<string, unknown> = {};
  for (const id of SETTING_IDS) values[id] = SETTINGS[id].default;
  return values as Settings;
}

/**
 * Whether `value` is allowed for `def`: the right type, within limits, one of the options.
 * @param def the setting
 * @param value a value read from the settings file
 */
export function isValid(def: SettingDef, value: unknown): boolean {
  switch (def.kind) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'number':
      return (
        Number.isInteger(value) && (value as number) >= def.min && (value as number) <= def.max
      );
    case 'choice':
      return typeof value === 'string' && def.options.includes(value);
    case 'text':
      return typeof value === 'string';
  }
}
