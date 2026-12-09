// registry.ts: every command, with its title, menu, shortcut and action.
//
// Why it exists: BUILD_BRIEF section 7 makes "command" an extension point: one
// entry gives a palette row, an optional shortcut and a native menu item, and
// the shortcuts reference is generated from the same list (ADR 0023). Titles
// live in `strings.commands` under the command's id, so text stays in one
// module; the types make sure none is missing.
// Talks to: the controller and the editor view passed in `CommandContext`.

import type { EditorView } from '@codemirror/view';
import { keepSelection } from '../bench/kept';
import { PACKAGES_INPUT_ID } from '../packages/PackagesPanel';
import { SETTINGS_SEARCH_ID } from '../settings/SettingsPage';
import type { Controller, Tab } from '../state/controller';
import { isRunning } from '../state/run';
import { TERMINAL_KEY, toggleTerminal } from '../terminal/keyboard';
import { stepGlow, toggleGlow } from '../theme/glow';

/** What a command can reach when it runs. */
export interface CommandContext {
  /** The window's state and actions. */
  controller: Controller;
  /** The active tab. */
  tab: Tab;
  /** The active editor, when the code is on screen. */
  view: EditorView | null;
}

/** The native menu a command sits in, in menu-bar order. */
export const MENUS = ['file', 'edit', 'run', 'view', 'help'] as const;

/** One menu of the menu bar. */
export type MenuId = (typeof MENUS)[number];

/** One command. */
export interface Command {
  /** Which menu it appears in. */
  menu: MenuId;
  /** Shortcuts in CodeMirror's notation; the first is the one shown. */
  keys?: readonly string[];
  /** Does the work. */
  run(context: CommandContext): void;
  /** Whether it can run now; always, when left out. */
  enabled?(context: CommandContext): boolean;
}

const workspace = ({ controller }: CommandContext) => controller.app.get().screen === 'workspace';

// Every command, in menu order. To add one, add an entry here and its title in
// `strings.commands`; the types refuse a command without a title.
const DEFINITIONS = {
  'tab.new': {
    menu: 'file',
    keys: ['Mod-t'],
    run: ({ controller }) => newTabWithFocus(controller),
  },
  'tab.close': {
    menu: 'file',
    keys: ['Mod-w'],
    // With Settings shown, its tab is the one on screen; the code tab under it stays.
    run: ({ controller, tab }) =>
      controller.app.get().screen === 'settings'
        ? controller.closeSettings()
        : controller.closeTab(tab.id),
  },
  'tab.reopen': {
    menu: 'file',
    keys: ['Mod-Shift-t'],
    run: ({ controller }) => controller.reopenTab(),
  },
  'tab.rename': {
    menu: 'file',
    keys: ['F2'],
    run: ({ controller, tab }) => controller.startRename(tab.id),
  },
  'folder.open': {
    menu: 'file',
    keys: ['Mod-o'],
    run: ({ controller, tab }) => void controller.openFolder(tab.id),
  },
  'folder.close': {
    menu: 'file',
    run: ({ controller, tab }) => controller.setFolder(tab.id, null),
    enabled: ({ tab }) => tab.folder !== null,
  },
  'file.save': {
    menu: 'file',
    keys: ['Mod-s'],
    run: ({ controller, tab, view }) => void save(controller, tab, view),
  },
  'snippet.save': {
    menu: 'file',
    keys: ['Mod-Shift-s'],
    run: ({ controller }) => controller.openSheet('saveSnippet'),
  },
  'snippet.open': {
    menu: 'file',
    keys: ['Mod-Shift-o'],
    run: ({ controller }) => controller.openSheet('snippets'),
  },
  'code.format': {
    menu: 'edit',
    keys: ['Shift-Alt-f'],
    run: ({ controller, tab, view }) => void formatInto(controller, tab, view),
    enabled: (context) => workspace(context) && context.view !== null,
  },
  'run.run': {
    menu: 'run',
    keys: ['Mod-Enter'],
    // From Settings, Run goes back to the code, so the results it makes can be seen.
    run: ({ controller, tab }) => {
      controller.showScreen('workspace');
      controller.run(tab.id);
    },
  },
  'run.stop': {
    menu: 'run',
    keys: ['Mod-.'],
    run: ({ controller, tab }) => controller.stop(tab.id),
    enabled: ({ controller, tab }) => {
      const run = controller.runs.get()[tab.id];
      return run ? isRunning(run) : false;
    },
  },
  'run.logpoint': {
    menu: 'run',
    keys: ['F9'],
    run: ({ controller, tab, view }) => {
      if (view)
        controller.toggleLogpoint(
          tab.id,
          view.state.doc.lineAt(view.state.selection.main.head).number,
        );
    },
    enabled: (context) => context.view !== null,
  },
  'run.toggleMode': {
    menu: 'run',
    keys: ['Mod-Shift-m'],
    run: ({ controller }) =>
      controller.setMode(controller.settings.get()['run.mode'] === 'live' ? 'manual' : 'live'),
  },
  'run.compare': { menu: 'run', run: ({ controller }) => controller.openSheet('compare') },
  'run.stopCompare': {
    menu: 'run',
    enabled: ({ tab }) => tab.compare.length > 0,
    run: ({ controller, tab }) => controller.setCompare(tab.id, []),
  },
  // The sheet reads the editor's selections, and the kept ones, when it opens (ADR 0025).
  'run.benchmark': { menu: 'run', run: ({ controller }) => controller.openSheet('benchmark') },
  'run.keepSelection': {
    menu: 'run',
    keys: ['Mod-Shift-b'],
    run: ({ view }) => view && keepSelection(view),
    enabled: (context) => workspace(context) && context.view !== null,
  },
  'env.tab': {
    menu: 'run',
    keys: ['Mod-Shift-e'],
    run: ({ controller }) => controller.openSheet('env'),
  },
  'env.global': { menu: 'run', run: ({ controller }) => controller.openSheet('globalEnv') },
  'packages.installMissing': {
    menu: 'run',
    run: ({ controller, tab }) => void controller.installMissing(tab.id),
    enabled: ({ controller, tab }) => (controller.runs.get()[tab.id]?.missing.length ?? 0) > 0,
  },
  'view.palette': {
    menu: 'view',
    keys: ['Mod-Shift-p', 'Mod-k'],
    run: ({ controller }) => controller.openSheet('palette'),
  },
  'view.settings': {
    menu: 'view',
    keys: ['Mod-,'],
    run: ({ controller }) => {
      controller.showScreen('settings');
      // Opened again, the page is already there; after any sheet has handed focus back, search takes it.
      requestAnimationFrame(() => document.getElementById(SETTINGS_SEARCH_ID)?.focus());
    },
  },
  'view.theme': { menu: 'view', run: ({ controller }) => controller.openSheet('themes') },
  'view.panel': { menu: 'view', keys: ['Mod-j'], run: ({ controller }) => controller.showPanel() },
  'view.console': { menu: 'view', run: ({ controller }) => controller.showPanel('console') },
  'view.inspector': { menu: 'view', run: ({ controller }) => controller.showPanel('inspector') },
  'view.packages': {
    menu: 'view',
    run: ({ controller }) => {
      controller.showPanel('packages');
      // After the panel renders and any sheet has handed focus back: ready to type a name.
      requestAnimationFrame(() => document.getElementById(PACKAGES_INPUT_ID)?.focus());
    },
  },
  // Inside the terminal this key stays the app's, so it is always the way out (`terminal/keyboard.ts`).
  'view.terminal': {
    menu: 'view',
    keys: [TERMINAL_KEY],
    run: ({ controller, view }) => toggleTerminal(controller, view),
  },
  // The "Glow brightness" setting, from the palette (`theme/glow.ts`).
  'view.toggleGlow': { menu: 'view', run: ({ controller }) => toggleGlow(controller) },
  'view.brighterGlow': { menu: 'view', run: ({ controller }) => stepGlow(controller, 1) },
  'view.dimmerGlow': { menu: 'view', run: ({ controller }) => stepGlow(controller, -1) },
  'tab.next': { menu: 'view', keys: ['Ctrl-Tab'], run: ({ controller }) => controller.cycleTab(1) },
  'tab.previous': {
    menu: 'view',
    keys: ['Ctrl-Shift-Tab'],
    run: ({ controller }) => controller.cycleTab(-1),
  },
  'help.shortcuts': {
    menu: 'help',
    keys: ['F1'],
    run: ({ controller }) => controller.openSheet('shortcuts'),
  },
} satisfies Record<string, Command>;

/**
 * Opens a new tab and lets its editor take the keyboard: focus leaves the control that had
 * it (a tab, the + button), so the window's focus rule hands it to the new editor.
 * @param controller the window's state and actions
 */
export function newTabWithFocus(controller: Controller): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  void controller.newTab();
}

/** The id of a command, such as `tab.new`. */
export type CommandId = keyof typeof DEFINITIONS;

/**
 * Every command, in menu order. To add one, add an entry to the list above and
 * its title in `strings.commands`; the types refuse a command without a title.
 */
export const COMMANDS: Readonly<Record<CommandId, Command>> = DEFINITIONS;

/** Every command id, in menu order. */
export const COMMAND_IDS = Object.keys(COMMANDS) as CommandId[];

/**
 * Whether a command can run in `context`.
 * @param id the command
 * @param context the window, tab and editor
 */
export function isEnabled(id: CommandId, context: CommandContext): boolean {
  const command: Command = COMMANDS[id];
  return command.enabled?.(context) ?? true;
}

/**
 * Everything is saved as it changes; Save formats first when "Format on save"
 * is on, so the habit of pressing Cmd/Ctrl+S does what people expect.
 */
async function save(controller: Controller, tab: Tab, view: EditorView | null) {
  if (controller.settings.get()['format.onSave']) await formatInto(controller, tab, view);
}

/**
 * Replaces the editor's text with the formatted code as one undoable change.
 * A project formatter can take a second; anything typed meanwhile wins over its result.
 */
async function formatInto(controller: Controller, tab: Tab, view: EditorView | null) {
  const before = view?.state.doc.toString();
  const formatted = await controller.formatCode(tab.id);
  if (formatted === null || view === null) return;
  const now = view.state.doc.toString();
  if (now !== before || formatted === now) return;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: formatted } });
}
