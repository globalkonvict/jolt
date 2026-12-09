// settings.ts: turns the editor settings into CodeMirror extensions and CSS.
//
// Why it exists: BUILD_BRIEF section 3.2 lists font, size, tab width, line
// numbers, word wrap and an optional Vim keymap; completion as you type and
// ligatures can be turned off too. Size and font are CSS custom
// properties on the root, because the results column must share the editor's
// line height to stay on its lines. The rest live in one CodeMirror
// compartment that is swapped when a setting changes. The Vim keymap is loaded
// only when turned on, so nobody else downloads it.
// Talks to: the settings store; `Editor.tsx` owns the compartment.

import { autocompletion } from '@codemirror/autocomplete';
import { javascriptLanguage, scopeCompletionSource } from '@codemirror/lang-javascript';
import { indentUnit } from '@codemirror/language';
import { Compartment, EditorState, type Extension, type StateEffect } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import type { Settings } from '../settings/registry';
import { cleanFamily, codeStack } from '../theme/theme';

/** Tab width, line numbers and wrapping, where the line-number gutter belongs. */
export const settingsCompartment = new Compartment();
/** The Vim keymap, first in the editor so it comes before the other keymaps (its README). */
export const vimCompartment = new Compartment();

/** The settings that change the editor's extensions. */
export type EditorSettings = Pick<
  Settings,
  | 'editor.tabWidth'
  | 'editor.lineNumbers'
  | 'editor.wordWrap'
  | 'editor.vim'
  | 'editor.autocomplete'
>;

/** Picks the editor's own settings, so other settings changing does not reconfigure it. */
export function editorSettingsOf(s: Settings): EditorSettings {
  return {
    'editor.tabWidth': s['editor.tabWidth'],
    'editor.lineNumbers': s['editor.lineNumbers'],
    'editor.wordWrap': s['editor.wordWrap'],
    'editor.vim': s['editor.vim'],
    'editor.autocomplete': s['editor.autocomplete'],
  };
}

/**
 * Globals that Node.js, Bun and Deno all have, so completing one is never wrong.
 * The webview's own `globalThis` is not offered: most of it (`document`, `HTMLElement`)
 * does not exist where the code runs.
 */
const GLOBAL_NAMES = (
  'AbortController Array ArrayBuffer BigInt Blob Boolean DataView Date Error Headers Intl JSON ' +
  'Map Math Number Object Promise Proxy Reflect RegExp Request Response Set String Symbol ' +
  'TextDecoder TextEncoder URL URLSearchParams Uint8Array WeakMap WeakSet atob btoa ' +
  'clearInterval clearTimeout console crypto decodeURIComponent encodeURIComponent fetch ' +
  'isFinite isNaN parseFloat parseInt performance queueMicrotask setInterval setTimeout ' +
  'structuredClone'
).split(' ');

/** Names in the code, keywords and snippets (from `javascript()`), plus the shared globals. */
const completion: Extension = [
  autocompletion(),
  javascriptLanguage.data.of({
    autocomplete: scopeCompletionSource(
      Object.fromEntries(
        GLOBAL_NAMES.filter((name) => name in globalThis).map((name) => [
          name,
          (globalThis as Record<string, unknown>)[name],
        ]),
      ),
    ),
  }),
];

let vimModule: Promise<typeof import('@replit/codemirror-vim')> | null = null;

/** Loads the Vim keymap once. */
function loadVim() {
  if (vimModule === null) vimModule = import('@replit/codemirror-vim');
  return vimModule;
}

/**
 * The changes that apply the editor settings. Resolves once the Vim keymap has
 * loaded, when it is on.
 * @param s the editor settings
 */
export async function editorSettings(s: EditorSettings): Promise<StateEffect<unknown>[]> {
  const vim = s['editor.vim'] ? await loadVim() : null;
  return [
    vimCompartment.reconfigure(vim ? vim.vim() : []),
    settingsCompartment.reconfigure(settingsExtensions(s)),
  ];
}

function settingsExtensions(s: EditorSettings): Extension[] {
  return [
    EditorState.tabSize.of(s['editor.tabWidth']),
    indentUnit.of(' '.repeat(s['editor.tabWidth'])),
    s['editor.lineNumbers'] ? lineNumbers() : [],
    s['editor.wordWrap'] ? EditorView.lineWrapping : [],
    s['editor.autocomplete'] ? completion : [],
  ];
}

/** The smallest line height: a line is a 24px target (WCAG 2.5.8), see global.css. */
const MIN_LINE = 24;

/**
 * Sets the code font and size on the root, for the editor and the results.
 * @param s every setting
 * @param root the element to set them on
 */
export function applyCodeFont(s: Settings, root: HTMLElement = document.documentElement): void {
  const size = s['editor.fontSize'];
  root.style.setProperty('--code-size', `${size}px`);
  // The default 14px text sits on a 24px line; larger text keeps that proportion.
  root.style.setProperty('--code-line', `${Math.max(MIN_LINE, Math.round((size * 12) / 7))}px`);
  root.style.setProperty('--code-ligatures', s['editor.ligatures'] ? 'normal' : 'none');
  // Quotes and semicolons are removed, so the name cannot end the property early.
  // Set inline on the root, it wins over a theme's font (`--theme-font-code` in global.css).
  const family = cleanFamily(s['editor.fontFamily']);
  if (family === '') root.style.removeProperty('--font-code');
  else root.style.setProperty('--font-code', codeStack(family));
}
