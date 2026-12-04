// vscode.ts: reads VS Code colour theme files and converts them to Jolt theme
// files (BUILD_BRIEF section 3.3, ADR 0025 section 5).
//
// Why it exists: users can drop a VS Code theme into the themes folder. VS Code
// theme files allow comments and trailing commas, so they need a tolerant JSON
// reader first. The converted object is checked and laid over a built-in theme
// by `parseUserTheme` in `themes.ts`, which is the only caller.
// Talks to: `strings.themes` for refusals.

import { strings } from '../strings';

type Json = Record<string, unknown>;

/** What conversion produces: the shape of a Jolt theme file, before checking. */
export interface ConvertedTheme {
  /** Theme name. */
  name: string;
  /** Built-in theme to lay it over. */
  kind: 'dark' | 'light';
  /** Jolt colour tokens found. */
  colors: Record<string, string>;
  /** Jolt syntax tags found. */
  syntax: Record<string, string>;
}

/**
 * Parses JSON that may contain `//` and `/* *\/` comments and trailing commas.
 * Throws like `JSON.parse` when the result is not JSON.
 * @param text the file's text
 */
export function parseTolerantJson(text: string): unknown {
  let out = '';
  let comma = -1; // where in `out` the last comma is, while only blanks follow it
  let i = 0;
  while (i < text.length) {
    const c = text[i] as string;
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 2;
      continue;
    }
    let piece = c;
    if (c === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      piece = text.slice(i, end + 1);
      i = end;
    }
    i++;
    if (/\s/.test(c)) {
      out += c;
      continue;
    }
    if ((c === '}' || c === ']') && comma >= 0) out = out.slice(0, comma) + out.slice(comma + 1);
    comma = c === ',' ? out.length : -1;
    out += piece;
  }
  return JSON.parse(out);
}

const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * True when the file is a VS Code theme rather than a Jolt one.
 * @param data the parsed file
 */
export function isVscodeTheme(data: Json): boolean {
  if (isObject(data.syntax)) return false;
  return (
    'tokenColors' in data ||
    'include' in data ||
    'type' in data ||
    (isObject(data.colors) && Object.keys(data.colors).some((k) => k.includes('.')))
  );
}

/** Jolt token -> VS Code keys, first present wins. */
const COLOUR_KEYS: Record<string, string[]> = {
  ground: ['editor.background'],
  panel: ['panel.background', 'sideBar.background', 'editorGroupHeader.tabsBackground'],
  raised: ['editorWidget.background', 'dropdown.background', 'input.background'],
  ink: ['editor.foreground', 'foreground'],
  'ink-muted': [
    'descriptionForeground',
    'editorLineNumber.activeForeground',
    'editorLineNumber.foreground',
  ],
  rule: [
    'panel.border',
    'editorGroup.border',
    'sideBar.border',
    'editorIndentGuide.background1',
    'editorIndentGuide.background',
  ],
  'rule-strong': ['input.border', 'dropdown.border', 'contrastBorder', 'focusBorder'],
  strip: ['titleBar.activeBackground', 'activityBar.background', 'tab.activeBackground'],
  'strip-ink': ['titleBar.activeForeground', 'activityBar.foreground', 'tab.activeForeground'],
  'strip-ink-muted': [
    'titleBar.inactiveForeground',
    'tab.inactiveForeground',
    'activityBar.inactiveForeground',
  ],
  'strip-hover': ['tab.hoverBackground', 'list.hoverBackground'],
  accent: ['focusBorder', 'button.background', 'textLink.foreground'],
  selection: ['editor.selectionBackground', 'list.activeSelectionBackground'],
  'active-line': ['editor.lineHighlightBackground'],
  error: ['editorError.foreground', 'errorForeground'],
  'error-ground': ['inputValidation.errorBackground', 'diffEditor.removedTextBackground'],
  warning: ['editorWarning.foreground', 'list.warningForeground'],
  'warning-ground': ['inputValidation.warningBackground'],
};

/** Older themes: global `settings` key to Jolt token, used as the last fallback. */
const GLOBAL_KEYS: Record<string, string> = {
  ground: 'background',
  ink: 'foreground',
  selection: 'selection',
  'active-line': 'lineHighlight',
};

/** Jolt tag -> candidate TextMate scopes, in order. */
const SCOPES: Record<string, string[]> = {
  keyword: ['keyword', 'keyword.control', 'storage', 'storage.type'],
  string: ['string', 'string.quoted'],
  number: ['constant.numeric', 'constant'],
  comment: ['comment', 'punctuation.definition.comment'],
  function: ['entity.name.function', 'support.function', 'meta.function-call'],
  type: ['entity.name.type', 'support.type', 'entity.name.class', 'storage.type'],
  property: [
    'variable.other.property',
    'meta.object-literal.key',
    'support.variable.property',
    'variable',
  ],
  punctuation: ['punctuation', 'meta.brace', 'keyword.operator'],
};

const KINDS: Record<string, 'dark' | 'light'> = {
  dark: 'dark',
  hcDark: 'dark',
  hc: 'dark',
  light: 'light',
  hcLight: 'light',
};

/** Relative luminance of `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`; null for anything else. */
function luminance(colour: string | undefined): number | null {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(colour?.trim() ?? '')?.[1];
  if (!hex) return null;
  const long = hex.length <= 4 ? [...hex].map((h) => h + h).join('') : hex;
  const [r, g, b] = [0, 2, 4].map((at) => {
    const v = Number.parseInt(long.slice(at, at + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

interface Rule {
  scope: string;
  foreground: string;
}

/** One rule per usable scope, in file order; descendant selectors are dropped. */
function scopeRules(tokenColors: unknown[]): Rule[] {
  const rules: Rule[] = [];
  for (const entry of tokenColors) {
    if (!isObject(entry) || !isObject(entry.settings)) continue;
    const foreground = entry.settings.foreground;
    if (typeof foreground !== 'string') continue;
    const list = Array.isArray(entry.scope) ? entry.scope : [entry.scope];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      for (const part of item.split(',')) {
        const scope = part.trim();
        if (scope !== '' && !/\s/.test(scope)) rules.push({ scope, foreground });
      }
    }
  }
  return rules;
}

function syntaxColours(rules: Rule[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [tag, candidates] of Object.entries(SCOPES)) {
    const exact = candidates.map((c) => rules.find((r) => r.scope === c)).find(Boolean);
    const prefix = candidates
      .map((c) => rules.find((r) => r.scope.startsWith(`${c}.`)))
      .find(Boolean);
    const found = exact ?? prefix;
    if (found) out[tag] = found.foreground;
  }
  return out;
}

/** The first `settings` of an entry with no scope: the older way to give editor colours. */
function globalSettings(tokenColors: unknown[]): Json {
  for (const entry of tokenColors) {
    if (isObject(entry) && entry.scope === undefined && isObject(entry.settings)) {
      return entry.settings;
    }
  }
  return {};
}

function editorColours(colors: Json, tokenColors: unknown[]): Record<string, string> {
  const global = globalSettings(tokenColors);
  const out: Record<string, string> = {};
  for (const [token, keys] of Object.entries(COLOUR_KEYS)) {
    const key = keys.find((k) => typeof colors[k] === 'string');
    const value = key ? colors[key] : global[GLOBAL_KEYS[token] ?? ''];
    if (typeof value === 'string') out[token] = value;
  }
  // Text must stay on the ground it was designed for: strip tokens travel together.
  if (out.strip === undefined) {
    for (const t of ['strip', 'strip-ink', 'strip-ink-muted', 'strip-hover']) delete out[t];
  } else if (out['strip-ink'] === undefined) {
    if (out.ink) out['strip-ink'] = out.ink;
    if (out['ink-muted']) out['strip-ink-muted'] = out['ink-muted'];
    else delete out['strip-ink-muted'];
  }
  return out;
}

/**
 * Converts a VS Code theme to Jolt's theme shape, or says why it cannot be.
 * @param data the parsed file, already known to be a VS Code theme
 * @param fileName used as the name when the file has none
 */
export function convertVscodeTheme(data: Json, fileName?: string): ConvertedTheme | string {
  if (data.include !== undefined) return strings.themes.vscodeInclude;
  if (data.colors !== undefined && !isObject(data.colors)) return strings.themes.vscodeBadColours;
  if (data.tokenColors !== undefined && !Array.isArray(data.tokenColors)) {
    return strings.themes.vscodeBadColours;
  }
  const name =
    typeof data.name === 'string' && data.name.trim() !== ''
      ? data.name.trim()
      : fileName?.replace(/\.json$/i, '');
  if (!name) return strings.themes.noName;
  const tokenColors = (data.tokenColors ?? []) as unknown[];
  const colors = editorColours((data.colors ?? {}) as Json, tokenColors);
  const light = luminance(colors.ground);
  const fromType = typeof data.type === 'string' ? KINDS[data.type] : undefined;
  const kind = fromType ?? (light !== null && light >= 0.5 ? 'light' : 'dark');
  return { name, kind, colors, syntax: syntaxColours(scopeRules(tokenColors)) };
}
