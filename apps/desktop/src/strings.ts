// strings.ts: every piece of text the app shows.
//
// Why it exists: UI strings live in one module so the app can be translated
// later without hunting through components (BUILD_BRIEF section 9.2). There is
// deliberately no i18n framework yet. Tone: plain, brief, never cute; an error
// says what happened and what to do (Appendix C).
// Talks to: nothing. Every component imports from here.

import type { StopReason } from '@jolt/protocol';
import product from '../../../product.json';
import type { CommandId, MenuId } from './commands/registry';
import type { SectionId, SettingId } from './settings/registry';

/** The product name, from product.json (a rename is a one-file change). */
export const PRODUCT_NAME = product.name;

/** "Cmd" on macOS, "Ctrl" elsewhere, for shortcut hints. */
export const MOD_KEY = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '')
  ? 'Cmd'
  : 'Ctrl';

/** Display names of runtime ids, for text that names a runtime the app has not detected. */
const RUNTIME_NAMES: Record<string, string> = { node: 'Node.js', bun: 'Bun', deno: 'Deno' };

/** Other words the palette finds a command by (M5 critique F23). */
const COMMAND_KEYWORDS: Partial<Record<CommandId, string>> = {
  'folder.open': 'project directory',
  'code.format': 'prettier biome dprint pretty',
  'run.toggleMode': 'auto',
  'run.logpoint': 'breakpoint log',
  'run.compare': 'node bun deno side by side diff',
  'run.keepSelection': 'bench',
  'run.benchmark': 'bench speed performance ops',
  'env.tab': 'dotenv secret api key',
  'env.global': 'global all',
  'packages.installMissing': 'npm dependencies modules',
  'view.settings': 'preferences options font theme',
  'view.theme': 'appearance colours colors dark light',
  'view.packages': 'npm dependencies modules install',
  'snippet.open': 'library templates',
  'help.shortcuts': 'keys keyboard hotkeys keybindings',
  'view.toggleGlow': 'neon shadow brightness static off on',
  'view.brighterGlow': 'neon shadow brightness more increase',
  'view.dimmerGlow': 'neon shadow brightness less decrease',
  'view.terminal': 'shell terminal command line bash zsh powershell',
};

/** Text shown by the app, grouped by where it appears. */
export const strings = {
  strip: {
    run: 'Run',
    /** Run button tooltip, with the platform modifier key. */
    runShortcut: (mod: string) => `Run (${mod}+Enter)`,
    /** The window's hidden top-level heading. */
    heading: (title: string) => `${PRODUCT_NAME}: ${title}`,
    stop: 'Stop',
    /** Stop button tooltip, with the platform modifier key. */
    stopShortcut: (mod: string) => `Stop (${mod}+.)`,
    live: 'Live',
    manual: 'Manual',
    modeLabel: 'Run mode',
    modeHelp: 'Live runs your code shortly after you stop typing. Manual runs it on Run.',
    runtimeLabel: 'Runtime',
    noRuntimes: 'No runtime found',
    scanning: 'Finding runtimes…',
    /** Shown beside a runtime that is older than the supported minimum. */
    tooOld: (minimum: string) => `too old (needs ${minimum})`,
  },
  results: {
    label: 'Results',
    /** Count badge beside a line that produced several values. */
    more: (count: number) => `×${count}`,
    /** Tooltip of the count badge. */
    moreLabel: (count: number) => `${count} results from this line`,
    /** The history toggle's name: it lists every result of a line, as in a loop. */
    historyToggle: (line: number, open: boolean) =>
      `${open ? 'Hide' : 'Show'} every result of line ${line}`,
    /** Added to a row's accessible name when its line has a history to list. */
    historyHint: (open: boolean) =>
      open ? 'every result listed below, Left arrow hides them' : 'Right arrow lists every result',
    /** The history list's accessible name. */
    historyLabel: (line: number) => `Every result of line ${line}, oldest first`,
    /** The last entry of a history longer than the list shows. */
    historyMore: (count: number) =>
      `… ${count} more not listed. Raise "Values shown per line" in Settings to keep more values.`,
    changed: 'changed since the last run',
    outdatedRow: 'from before your last edit',
    outdated: 'Results from before your last edit',
    /** A result's accessible name. */
    lineLabel: (line: number, text: string) => `Line ${line}: ${text}`,
    /** An error result's accessible name. */
    errorLabel: (line: number, text: string) => `Line ${line}, error: ${text}`,
  },
  panel: {
    console: 'Console',
    inspector: 'Inspector',
    terminal: 'Terminal',
    expand: 'Show panel',
    collapse: 'Hide panel',
    emptyConsole:
      'Nothing logged yet. Output from console.log and friends appears here with its line.',
    emptyInspector:
      'Select a result to inspect it. Use the arrow keys in the results column, then Enter.',
    /** A console row's line-number button. */
    lineLink: (line: number) => `Go to line ${line}`,
  },
  terminal: {
    /** The toolbar's shell select. */
    shell: 'Shell',
    /** The choice stored as an empty path: the user's own shell, named when it is known. */
    loginShell: (name: string | null) => (name ? `Your login shell (${name})` : 'Your login shell'),
    restart: 'Restart',
    clear: 'Clear',
    /** The toolbar's reminder of the way out, since the shell keeps Tab and Escape. */
    leaveHint: (keys: string) => `${keys} returns to the code`,
    /** The accessible name of xterm.js's input. */
    inputLabel: 'Terminal input',
    /** Said under the toolbar once the shell has exited. */
    ended: (code: number | null) =>
      `The shell ended${code === null ? '' : ` with exit code ${code}`}. Press Enter or Restart to start it again.`,
    /** The backend's message says what to do next. */
    failed: (message: string) =>
      `The shell could not start: ${message} Press Enter or Restart to try again.`,
    /** The browser preview's stand-in (`ipc/previewTerminal.ts`). */
    preview: {
      shell: 'Preview stand-in',
      banner: [
        'This is the browser preview of the terminal. Real shells run in the desktop app.',
        'Here, what you type is echoed and nothing runs.',
      ],
      /** The stand-in's answer to Enter: what the desktop app would do, never made-up output. */
      wouldRun: (command: string) => `The desktop app would run: ${command}`,
    },
  },
  inspector: {
    /** The inspector tree's accessible name. */
    tree: (line: number) => `Value from line ${line}`,
    /** Which of a loop line's values the inspector shows. */
    iteration: (n: number, total: number) => `Value ${n} of ${total}`,
    /** The value-history scrubber's accessible name (ADR 0025). */
    scrub: 'Value history',
    /** The inspector's label: which line it shows. */
    heading: (line: number) => `Line ${line}`,
    /** What wrote the inspected value, for console output. */
    logged: (method: string, count: number) =>
      count === 1 ? `console.${method}` : `console.${method}, ${count} arguments`,
    previous: 'Previous value',
    next: 'Next value',
    loading: 'Loading…',
    /** Last row of a container the runner cut short. */
    itemsLeftOut: (count: number) => `… ${count} more not shown`,
  },
  viewers: {
    /** The viewer tabs' accessible name. */
    label: 'Show as',
    /** Each viewer's tab title. Adding a viewer without a title here does not compile. */
    titles: { table: 'Table', json: 'JSON', response: 'Response', tree: 'Tree' },
    /** The table's row-number column head, as `console.table` prints it. */
    index: '(index)',
    /** The table head of an array row's values, by position. */
    column: (n: number) => String(n),
    /** The table head of rows that are plain values, as `console.table` prints it. */
    values: 'Values',
    /** Under a table whose value the runner cut short. */
    moreRows: (count: number) => `${count} more rows not shown`,
    /** Under a table of an object's properties that the runner cut short. */
    moreProperties: 'More properties not shown',
    headers: 'Headers',
    body: 'Body',
    noHeaders: 'No headers.',
    emptyBody: 'Empty body.',
    reading: 'Reading the body…',
    /** Under a body that was cut short. */
    bodyCut: (shown: number, read: number, complete: boolean) =>
      complete
        ? `The first ${shown.toLocaleString('en')} of ${read.toLocaleString('en')} characters.`
        : `The first ${shown.toLocaleString('en')} characters; the body is over 1 MiB.`,
    /** Said once in the body section: why the code can still read the body. */
    bodyCopy: 'Read from a copy, so your code can still read the body.',
  },

  status: {
    idle: 'Ready',
    starting: 'Starting…',
    running: 'Running…',
    /** Status after a run ends. */
    finished: (ms: string) => `Finished in ${ms} ms`,
    syntaxError:
      'Syntax error, so nothing ran. The mistake is on the line marked in red or just before it.',
    /** Status in manual mode after the code changed: the results are from before the edit. */
    edited: (mod: string) => `Edited since the last run. Press Run (${mod}+Enter).`,
    /** Status after a run that threw an error nothing caught. */
    finishedWithError: (ms: string, line: number | null) =>
      line === null
        ? `Finished in ${ms} ms with an uncaught error. See the console.`
        : `Finished in ${ms} ms with an error at line ${line}.`,
    /** Status after a run stops early, with the reason and what to do. */
    stopped: (reason: StopReason) => stopText(reason),
    /** Title of the project folder in the status line. */
    folderTitle: (path: string) => `Project folder: ${path}. Click to choose another.`,
    /** The folder button's accessible name: what it is, then the folder name it shows. */
    folderLabel: (name: string) => `Project folder ${name}`,
    previewMode: 'Browser preview: replaying recorded runs',
    notRecorded:
      'This code has no recording, so browser preview cannot show its results. Open the desktop app to run it.',
    /** Status when a run could not start. */
    runFailed: (message: string) => `Could not run: ${message}`,
    noRuntime:
      'No JavaScript runtime found. Install Node.js 22.12 or newer, Bun 1.2 or newer, or Deno 2.0 or newer, then restart.',
    /** Status-line item when a Deno tab runs with some permissions turned off (ADR 0024). */
    limited: 'Limited permissions',
    /** Its title: what is off, and what a click does. */
    limitedTitle: (off: string[]) =>
      `Deno may not: ${off.join(', ')}. Click to change this in Settings.`,
  },
  compare: {
    /** What the sheet says before the list. */
    lead: 'Run this tab on up to three runtimes side by side. Lines where they disagree are marked, and the inspector shows each runtime’s result in full. Every run then starts one process per runtime.',
    /** The tab's own runtime in the list; it cannot be unticked. */
    own: (runtime: string) => `${runtime}, this tab’s runtime`,
    onlyOne:
      'Only one runtime is installed. Install Bun, Deno or another Node.js to compare, then scan again in Settings.',
    /** Shown once two runtimes are ticked besides the tab's own. */
    full: 'Three runtimes at most.',
    start: 'Compare',
    /** The compare bar's label, in label caps. */
    bar: 'Compare',
    /** The compare bar's count of lines that differ. */
    differ: (count: number) =>
      count === 0 ? 'No differences' : count === 1 ? '1 line differs' : `${count} lines differ`,
    /** The compare bar while a runtime is still running. */
    waiting: 'Running…',
    stop: 'Stop comparing',
    /** Above the inspector's list of runtimes when their results differ. */
    differsHere: 'The runtimes differ on this line.',
    /** The inspector's list of each runtime's result. */
    runtimesLabel: 'Each runtime’s result',
    /** A runtime that reported nothing on the line. */
    nothing: 'Nothing',
    /** The tab's own result row's accessible name while comparing. */
    rowLabel: (line: number, cells: string[], differs: boolean) =>
      `Line ${line}: ${cells.join('; ')}${differs ? '. The runtimes differ' : ''}`,
    /** One runtime's value inside `rowLabel`. */
    cell: (runtime: string, text: string | null) => `${runtime} ${text ?? 'nothing'}`,
    removed: 'A runtime this tab compared is no longer found, so the comparison now leaves it out.',
  },
  bench: {
    title: 'Benchmark selections',
    /** Fewer than two pieces of code are selected. */
    needTwo: (mod: string, keep: string, command: string) =>
      `Select two or more pieces of code to compare: hold ${mod} while you drag to add each one, or select one with the keyboard and press ${keep} to keep it before you select the next (${keep} with nothing selected forgets them). Then choose ${command} again, from the Run menu or the command palette.`,
    /** One selection, as the table names it. */
    selection: (index: number, line: number, endLine: number) =>
      line === endLine
        ? `Selection ${index}, line ${line}`
        : `Selection ${index}, lines ${line}–${endLine}`,
    /** What the sheet says under the table, in muted ink. */
    caveat: (runtime: string) =>
      `A micro-benchmark: each selection runs on its own in a loop in ${runtime}, after a warm-up. The tab’s code runs once first as setup, selections included. Numbers vary between runs and machines; differences inside the ± margin are noise.`,
    again: 'Run again',
    stop: 'Stop',
    close: 'Close',
    /** While it runs. */
    running: (seconds: number) => `Measuring… about ${seconds} s`,
    /** Column heads, in label caps. */
    columns: {
      selection: 'Selection',
      rate: 'Ops/sec',
      margin: 'Margin',
      verdict: 'Compared',
    },
    /** A rate's title: the full number and how many batches were timed. */
    rateTitle: (full: string, samples: number) =>
      `${full} operations per second, from ${samples} timed batches`,
    /** A case's margin of error, in the Margin column. */
    margin: (percent: string) => `±${percent}%`,
    fastest: 'Fastest',
    tie: 'Within the margin of the fastest',
    /** How many times slower than the fastest a case is. */
    slower: (times: string) => `${times}× slower`,
    async: 'Returns a promise; only synchronous code is timed.',
    /** A case that threw while being timed, with the error. */
    threw: (text: string) => `Threw ${text}`,
    /** Why there are no results. */
    syntax: (line: number, message: string) =>
      `The code does not parse at line ${line}: ${message}`,
    /** A selection that does not parse on its own. */
    selectionSyntax: (index: number, message: string) =>
      `Selection ${index} is not complete code on its own: ${message}`,
    /** The tab's own code threw during setup, before any timing. */
    setupThrew: (text: string) => `The tab’s code threw before any selection was timed: ${text}`,
    /** The benchmark ran past its time limit. */
    timeout: (seconds: number) =>
      `Stopped after ${seconds} s. A selection may be too slow to time, or may never end.`,
    stopped: 'Stopped before the results were in.',
    /** A selection printed so much that the run was stopped. */
    flood:
      'Stopped: a selection prints, and timing runs it many thousands of times. Take the console call out of the selection.',
    failed: 'The benchmark could not run; the status line says why.',
  },
  editor: {
    label: 'Code editor',
    leaveHint: 'Tab indents. To leave the editor, press Escape, then Tab.',
    /** Shown in an empty editor, such as a new tab. */
    placeholder: 'Type JavaScript or TypeScript. Each line’s result appears on the right.',
    logpoint: 'Logpoint: reports this line without editing the code',
  },
  console: {
    /** Status after a run stops early, with the reason and what to do. */
    stopped: (reason: StopReason) => stopText(reason),
    /** A group header's accessible name, open or closed. */
    group: (label: string, open: boolean) => `${label}, group, ${open ? 'open' : 'closed'}`,
    /** A group started with no label, as runtimes print it. */
    unnamedGroup: 'console.group',
    /** The accessible name of a table printed by console.table. */
    table: 'Table from console.table',
  },
  tabs: {
    label: 'Open tabs',
    /** Notices when session.json could not be fully restored at start. */
    sessionKept:
      'Some tabs in session.json could not be restored. The file as it was is kept as session.unreadable.json in the same folder.',
    sessionLost: 'Some tabs in session.json could not be restored.',
    newTab: 'New tab',
    /** Close button label for one tab. */
    close: (name: string) => `Close ${name}`,
    /** Hint for renaming a tab. */
    renameHint: 'Double-click to rename',
    renameLabel: 'Tab name',
    badName: 'A tab name ends in .ts, .tsx, .js, .jsx, .mjs or .mts, and has no slashes.',
    /** Error when another tab already has the name. */
    nameTaken: (name: string) => `Another tab is already called ${name}.`,
    /** The marker for tabs scrolled out of view on one side of the strip. */
    more: (count: number) =>
      `${count} more ${count === 1 ? 'tab' : 'tabs'}; click to show the nearest`,
  },
  commands: {
    'tab.new': 'New tab',
    'tab.close': 'Close tab',
    'tab.reopen': 'Reopen closed tab',
    'tab.rename': 'Rename tab',
    'folder.open': 'Open folder…',
    'folder.close': 'Close folder',
    'file.save': 'Save',
    'snippet.save': 'Save as snippet…',
    'snippet.open': 'Snippets…',
    'code.format': 'Format code',
    'run.run': 'Run',
    'run.stop': 'Stop',
    'run.logpoint': 'Add or remove a logpoint on this line',
    'run.toggleMode': 'Switch between live and manual',
    'run.compare': 'Compare runtimes…',
    'run.stopCompare': 'Stop comparing runtimes',
    'run.benchmark': 'Benchmark selections',
    'run.keepSelection': 'Keep selection for benchmark',
    'env.tab': 'Environment variables for this tab…',
    'env.global': 'Environment variables for every tab…',
    'packages.installMissing': 'Install missing packages',
    'view.palette': 'Command palette',
    'view.settings': 'Settings',
    'view.theme': 'Change theme…',
    'view.panel': 'Show or hide the bottom panel',
    'view.console': 'Show the console',
    'view.inspector': 'Show the inspector',
    'view.packages': 'Show packages',
    'view.terminal': 'Show or hide the terminal',
    'view.toggleGlow': 'Toggle glow',
    'view.brighterGlow': 'Brighter glow',
    'view.dimmerGlow': 'Dimmer glow',
    'tab.next': 'Next tab',
    'tab.previous': 'Previous tab',
    'help.shortcuts': 'Keyboard shortcuts',
  } satisfies Record<CommandId, string>,
  /** Other words the palette finds a command by, as Settings' search has. */
  commandKeywords: COMMAND_KEYWORDS,
  menus: {
    file: 'File',
    edit: 'Edit',
    run: 'Run',
    view: 'View',
    help: 'Help',
    /** macOS only: the Window menu of the system's own window items. */
    window: 'Window',
  } satisfies Record<MenuId | 'window', string>,
  sheet: {
    cancel: 'Cancel',
    save: 'Save',
    close: 'Close',
  },
  snippets: {
    title: 'Snippets',
    search: 'Search snippets',
    preview: 'Preview',
    none: 'No snippets yet. Save a tab with Save as snippet, or import a file.',
    /** Shown when the search matches nothing. */
    noMatch: (query: string) => `No snippet matches “${query}”.`,
    tooLarge:
      'This file is larger than 256 KB, so it is not shown here. Open it in another editor.',
    import: 'Import…',
    export: 'Export…',
    delete: 'Delete',
    /** The Delete button's second step; deleting a file cannot be undone. */
    confirmDelete: (name: string) => `Delete ${name} for good`,
    keep: 'Keep',
    insert: 'Insert at cursor',
    open: 'Open in new tab',
    folder: 'Snippets are plain files in',
    name: 'Snippet name',
    nameHint: 'Ends in .ts, .tsx, .js, .jsx, .mjs or .mts.',
    replaces: 'A snippet with this name exists; saving replaces it.',
    save: 'Save snippet',
    /** Status line notice after saving. */
    saved: (name: string) => `Saved snippet ${name}.`,
  },
  envSheet: {
    /** Title of the sheet for one tab; the tab's name follows it in the mono. */
    tabTitle: 'Environment variables for',
    globalTitle: 'Environment variables for every tab',
    variables: 'Variables, one NAME=value per line',
    hint: 'Comments start with #. Values with spaces go in quotes. Cmd/Ctrl+Enter saves.',
    /** Lines that are not variables, comments or blank. */
    /** The first bad line is quoted, since the field has no line numbers. */
    badLines: (lines: readonly number[], first: string) =>
      `${lines.length === 1 ? 'Line' : 'Lines'} ${lines.join(', ')} ${lines.length === 1 ? 'is' : 'are'} not NAME=value: “${first.trim().slice(0, 40)}”.`,
    file: '.env file, read before each run',
    noFile: 'None',
    chooseFile: 'Choose…',
    removeFile: 'Remove',
    /** The global names this tab also gets; its own win when a name is in both. */
    inherits: (names: readonly string[]) =>
      `Also gets ${names.join(', ')} from every tab's variables. The file comes next, and this tab's own win.`,
    privacy: 'Kept only on this computer, never logged.',
  },
  palette: {
    title: 'Command palette',
    placeholder: 'Type a command or its shortcut',
    /** Shown when nothing matches. */
    none: (query: string) => `No command matches “${query}”.`,
    /** The status-line button that opens the palette, for mouse users. */
    button: 'Commands',
    /** Its tooltip, with the palette's shortcuts. */
    buttonTitle: (keys: string) => `Command palette (${keys})`,
    /** The theme picker's field and list. */
    themeLabel: 'Theme',
    themePlaceholder: 'Type a theme. Up and Down preview it, Enter keeps it.',
    /** Shown when no theme matches. */
    themeNone: (query: string) => `No theme matches “${query}”.`,
    /** Beside the theme in use. */
    current: 'Current',
    shortcutsNote:
      'Every command is also in the command palette. Cmd on macOS is Ctrl on Windows and Linux.',
    /** macOS only: Tab skips buttons unless the system setting is on. */
    macTabNote:
      'On macOS, if Tab skips buttons, turn on Keyboard navigation in System Settings, Keyboard, or press Option+Tab.',
  },
  /** Keys that belong to one part of the window rather than to a command. */
  keysInPlace: {
    title: 'Editor, results and terminal',
    /** Each row: what it does, the macOS keys, the Windows and Linux keys. */
    rows: [
      ['Leave the code for the results', 'Esc, then ⇥', 'Esc, then Tab'],
      ['Move between results', '↑ ↓', 'Up, Down'],
      ['Inspect the focused result', '↩', 'Enter'],
      ['Open or close a value in the inspector', '← →', 'Left, Right'],
      ['Close the focused tab', '⌦', 'Delete'],
      ['Add a selection for a benchmark with the mouse', '⌘-drag', 'Ctrl-drag'],
      ['Zoom the window in, out, back to 100%', '⌘= ⌘- ⌘0', 'Ctrl+= Ctrl+- Ctrl+0'],
      ['Leave the terminal for the code', '⌃`', 'Ctrl+`'],
      [
        'Keys the terminal leaves to the app; the shell gets the rest, Esc and Tab too',
        '⌃`, ⇧⌘P and every ⌘ shortcut',
        'Ctrl+` and Ctrl+Shift+P',
      ],
    ] as const satisfies readonly (readonly [string, string, string])[],
  },
  /** Shown once in the status line on the first start, until the first edit (BUILD_BRIEF section 4.4). */
  firstRun: (product: string) =>
    `${product} runs your code with your own permissions, as if you ran it in a terminal.`,
  onboarding: {
    title: 'No JavaScript runtime found',
    /** The sentence under the title. */
    lead: (product: string) =>
      `${product} runs your code, with your own permissions, in Node.js, Bun or Deno already on this computer. None was found; choose one way to get one.`,
    /** A runtime that was found but is older than supported. */
    tooOld: (name: string, path: string, minimum: string) =>
      `${name} at ${path} was found, but it is older than ${minimum}, the oldest version supported.`,
    /** The recommended way's head. */
    installTitle: (product: string) => `Install Node.js for ${product} only`,
    /** What the install does, said before it starts. */
    installText: (product: string) =>
      `Downloads the long-term-support release from nodejs.org and checks its SHA-256 checksum. It stays in ${product}'s own folder: no administrator rights, and nothing else changes, not even PATH. Remove it any time in Settings.`,
    install: 'Install Node.js LTS',
    tryAgain: 'Try again',
    cancel: 'Cancel',
    cancelled: 'Cancelled. The partial download was deleted and nothing was kept.',
    progress: 'Install progress',
    phases: {
      checking: 'Finding the current LTS release',
      downloading: 'Downloading',
      verifying: 'Checking the SHA-256 checksum',
      unpacking: 'Unpacking',
    },
    /** Download progress with a known size. */
    of: (received: string, total: string) => `${received} of ${total} MB`,
    /** Download progress without a known size. */
    mb: (received: string) => `${received} MB`,
    yourselfTitle: 'Or install one yourself',
    yourselfText: 'Use the instructions of the runtime you prefer, or your usual version manager.',
    /** A button opening a runtime's install page in the browser. */
    openPage: (name: string) => `${name} install page`,
    scanText:
      'Then scan again: it looks in PATH, the version managers and the usual install folders.',
    scan: 'Scan again',
    stillNone:
      'Still none found. If you installed one just now, open a new terminal to check it runs, or set its path in Settings.',
    openSettings: 'Open Settings',
    /** Shown in the status line once the code window opens after the install. */
    installed: (product: string, path: string) => `Node.js installed for ${product} at ${path}.`,
  },
  packages: {
    tab: 'Packages',
    /** The prompt for packages a run imports that are not installed, after their names. */
    missingTail: (count: number) => `${count === 1 ? 'is' : 'are'} imported but not installed.`,
    /** The title of the amber mark on the import of a missing package. */
    missingMark: (name: string) =>
      `${name} is not installed. Install it from the console bar or the packages panel.`,
    install: 'Install',
    addLabel: 'Packages to install',
    addPlaceholder: 'zod@3 lodash',
    /** The accessible name of the list of packages found on npm. */
    suggestions: 'Packages found on npm',
    searching: 'Searching npm…',
    noneFound: 'No packages found. Check the spelling, or install the name as typed.',
    empty:
      'No packages yet. Type a name above, or import one in your code and install it when asked.',
    name: 'Package',
    wanted: 'Asked for',
    version: 'Installed',
    actions: 'Actions',
    notInstalled: 'not installed',
    update: 'Update',
    remove: 'Remove',
    /** Accessible names of the row buttons. */
    updateOne: (name: string) => `Update ${name}`,
    /** The accessible name of a row's Remove button. */
    removeOne: (name: string) => `Remove ${name}`,
    /** What the panel says about where packages go and how. */
    footnote: (manager: string, scripts: boolean) =>
      `Installed with ${manager}, never globally. Install scripts are ${scripts ? 'on (change in Settings)' : 'off'}. Names typed above are searched on registry.npmjs.org. Folder:`,
    /** The package manager each runtime's tab uses. */
    managers: {
      node: 'npm',
      bun: 'Bun',
      deno: 'npm, or Bun when no Node.js is found',
    } as Record<string, string>,
    /** What the panel says while the package manager works. */
    busy: (action: 'install' | 'update' | 'remove', names: readonly string[]) =>
      `${{ install: 'Installing', update: 'Updating', remove: 'Removing' }[action]} ${names.join(', ')}…`,
  },
  project: {
    /** Notice when the project asks for a runtime version that is not installed. */
    notInstalled: (asked: { runtime: string; range: string; source: string }) =>
      `This project asks for ${RUNTIME_NAMES[asked.runtime] ?? asked.runtime} ${asked.range} (in ${asked.source}), which is not installed. Install it with your version manager, then rescan runtimes in Settings.`,
  },
  format: {
    /** Notice when formatting failed; the message says why and what to do. */
    failed: (message: string) => `Could not format: ${message}`,
  },
  env: {
    /** Error when a tab's .env file could not be read before a run. */
    fileFailed: (path: string, message: string) =>
      `The .env file ${path} could not be read (${message}). Choose it again or remove it from the tab.`,
    /** Notice when lines of a tab's .env file were skipped; values over several lines are not supported. */
    fileBadLines: (path: string, lines: readonly number[]) =>
      `Skipped ${lines.length === 1 ? 'line' : 'lines'} ${lines.join(', ')} of ${path}: not NAME=value. A quoted value must end on its own line.`,
  },
  themes: {
    system: 'Match the system',
    notJson: 'It is not valid JSON.',
    noName: 'It has no "name".',
    badKind: '"kind" must be "dark" or "light", unless "extends" names a built-in theme.',
    /** `extends` names no built-in theme; lists the ones it can name. */
    badExtends: (ids: string[]) => `"extends" must name a built-in theme: ${ids.join(', ')}.`,
    badFonts:
      '"fonts" must be an object with optional "code", "ui" and "files". Each file needs a "family" and a "file" ending in .woff2, .woff, .ttf or .otf, and may give a "weight" such as 700 and a "style" of normal or italic.',
    fontsNeedFolder:
      'Font files work only in a theme folder: make a folder for the theme, name this file theme.json inside it, and put the fonts next to it.',
    fontFailed:
      'This font file could not be loaded. Check that it is next to theme.json, is under 16 MB and is a WOFF2, WOFF, TTF or OTF font.',
    badColours: '"colors" and "syntax" must be objects whose values are colours.',
    /** A VS Code theme that builds on another with `include`, which Jolt does not follow. */
    vscodeInclude:
      'It builds on another theme with "include", which Jolt does not follow. Copy that theme’s colours into this file.',
    /** A VS Code theme whose colours could not be read. */
    vscodeBadColours: 'Its "colors" or "tokenColors" are not in the form VS Code writes them.',
  },
  settings: {
    title: 'Settings',
    index: 'Settings sections',
    back: 'Back to code',
    search: 'Search settings',
    /** Shown when the search matches no setting. */
    noMatch: (query: string) => `No setting matches “${query}”.`,
    savedIn: 'Changes apply at once and are saved in',
    choose: 'Choose…',
    themesFolder: 'Theme files',
    /** Words that find the theme rows in settings search. */
    themesKeywords: 'colours colors dark light',
    reloadThemes: 'Reload themes',
    /** A theme file that could not be used. */
    themeProblem: (file: string, message: string) => `${file} was skipped: ${message}`,
    globalEnvHelp: 'Variables every tab gets. A tab can add its own or load a .env file.',
    edit: 'Edit…',
    detected: 'Detected runtimes',
    detectedHelp: 'Found when the app starts. Scan again after installing or updating one.',
    /** The sub-head over the Deno switches, and what they all share. */
    denoPermissions: {
      title: 'Deno permissions',
      help: 'Each switch turned off makes that action fail with a NotCapable error instead of asking. Node.js and Bun have no such switches.',
    },
    scanAgain: 'Scan again',
    /** How a runtime was found, from its `foundBy`. */
    foundBy: (how: string) =>
      ({
        managed: 'Installed by the app, for itself only',
        pinned: 'Your setting',
        PATH: 'On PATH',
      })[how] ?? `Found in ${how}`,
    remove: 'Remove',
    removing: 'Removing…',
    /** Shown beside a number outside its limits. */
    range: (min: number, max: number) => `Use a number from ${min} to ${max}.`,
    sections: {
      editor: 'Editor',
      run: 'Running code',
      formatting: 'Formatting',
      appearance: 'Appearance',
      runtimes: 'Runtimes',
      packages: 'Packages',
      terminal: 'Terminal',
      advanced: 'Advanced',
    } satisfies Record<SectionId, string>,
    /** Each setting's label, help shown under it, and other words search finds it by. */
    items: {
      'editor.fontFamily': {
        label: 'Code font',
        help: 'The name of a font installed on this computer. Leave empty for the bundled Atkinson Hyperlegible Mono.',
      },
      'editor.fontSize': {
        label: 'Code font size',
        help: 'In pixels. Lines grow with the text, so results stay beside their line.',
      },
      'editor.tabWidth': { label: 'Tab width', help: 'Spaces per indent level in the editor.' },
      'editor.lineNumbers': { label: 'Show line numbers' },
      'editor.wordWrap': { label: 'Wrap long lines' },
      'editor.autocomplete': {
        label: 'Suggest completions',
        help: 'While you type, suggest names from the code, keywords, snippets and JavaScript globals. Enter accepts a suggestion and Escape closes the list.',
        keywords: 'autocomplete intellisense suggestions',
      },
      'editor.ligatures': {
        label: 'Font ligatures',
        help: 'Join character pairs such as => and !== into one symbol, when the code font has ligatures. JetBrains Mono, used by some themes, does.',
        keywords: 'ligature fira jetbrains',
      },
      'editor.vim': {
        label: 'Vim keys',
        help: 'Edit with Vim keys. Run, Stop and the other shortcuts still work.',
      },
      'run.mode': {
        label: 'When code runs',
        help: 'Live runs shortly after you stop typing. Manual waits for Run.',
      },
      'run.debounceMs': {
        label: 'Pause before a live run',
        help: 'Milliseconds after the last keystroke.',
      },
      'run.timeoutMs': {
        label: 'Time limit per run',
        help: 'Milliseconds. Code that has not finished by then is stopped. Timers it leaves running carry on until the next run.',
      },
      'run.loopCap': {
        label: 'Values shown per line',
        help: 'How many values one line may show in a run, such as inside a loop. The rest are counted.',
      },
      'format.onSave': {
        label: 'Format on save',
        help: 'Format the tab each time you press Save: Cmd+S on macOS, Ctrl+S elsewhere.',
      },
      'format.useProjectFormatter': {
        label: "Use the project's formatter",
        help: 'In project mode, use its Prettier or Biome when it has a config and the tool installed. These settings apply otherwise.',
      },
      'format.indentWidth': { label: 'Indent width', help: 'Spaces per indent level.' },
      'format.useTabs': { label: 'Indent with tabs' },
      'format.lineWidth': { label: 'Line width', help: 'Longer lines are wrapped where possible.' },
      'format.semicolons': { label: 'Semicolons at line ends' },
      'format.singleQuotes': { label: 'Single quotes for strings' },
      'appearance.theme': {
        label: 'Theme',
        help: 'Add your own: drop a Jolt or VS Code colour theme (.json) into the themes folder, then reload themes.',
        keywords: 'colours colors dark light',
      },
      'appearance.glow': {
        label: 'Glow brightness',
        help: 'How brightly code glows in themes with a neon glow, in percent. 100 is the theme as designed; 0 turns the glow off.',
        keywords: 'neon shadow static',
      },
      'runtimes.preferred': {
        label: 'Runtime for new tabs',
        help: 'Each tab can still use any runtime.',
      },
      'runtimes.nodePath': {
        label: 'Node.js executable',
        help: 'A full path to use before any other Node.js. Leave empty to find it.',
      },
      'runtimes.bunPath': {
        label: 'Bun executable',
        help: 'A full path to use before any other Bun. Leave empty to find it.',
      },
      'runtimes.denoPath': {
        label: 'Deno executable',
        help: 'A full path to use before any other Deno. Leave empty to find it.',
      },
      'runtimes.denoRead': {
        label: 'Deno may read files',
        help: `${PRODUCT_NAME}’s own folders, and the project folder in project mode, stay readable so the code can run.`,
        keywords: 'permissions sandbox allow NotCapable',
      },
      'runtimes.denoWrite': { label: 'Deno may write files', keywords: 'permissions' },
      'runtimes.denoNet': { label: 'Deno may use the network', keywords: 'permissions fetch' },
      'runtimes.denoEnv': {
        label: 'Deno may read environment variables',
        help: 'Including the ones you set in Jolt.',
        keywords: 'permissions',
      },
      'runtimes.denoRun': { label: 'Deno may start other programs', keywords: 'permissions' },
      'runtimes.denoSys': {
        label: 'Deno may read system information',
        help: 'Such as the host name and free memory.',
        keywords: 'permissions',
      },
      'runtimes.denoFfi': { label: 'Deno may load native libraries', keywords: 'permissions ffi' },
      'runtimes.denoImport': {
        label: 'Deno may import modules from the web',
        keywords: 'permissions',
      },
      'packages.autoInstall': {
        label: 'Install missing packages automatically',
        help: 'Once the code has not changed for two seconds. Otherwise you are asked first.',
      },
      'packages.runScripts': {
        label: 'Let packages run install scripts',
        help: 'Install scripts run with your permissions and can do anything you can. Leave this off unless a package needs it.',
      },
      'terminal.shell': {
        label: 'Shell',
        help: 'The shell the terminal starts. A change applies the next time it starts; Restart in the terminal starts it now.',
        keywords: 'terminal bash zsh fish powershell cmd command line',
      },
      'terminal.fontSize': { label: 'Terminal font size', help: 'In pixels.' },
      'terminal.cursorStyle': { label: 'Terminal cursor shape' },
      'terminal.cursorBlink': {
        label: 'Blinking terminal cursor',
        help: 'Off by default: a still cursor is calmer and easier on anyone who finds motion distracting.',
      },
      'terminal.scrollback': {
        label: 'Terminal lines kept',
        help: 'How many lines of past output you can scroll back to.',
        keywords: 'scrollback history buffer',
      },
      'terminal.cwd': {
        label: 'Terminal starts in',
        help: 'Where a new shell starts. A tab without a project folder starts it in your home folder.',
        keywords: 'working directory cwd folder',
      },
      'terminal.screenReader': {
        label: 'Terminal screen reader support',
        help: 'Lets a screen reader read the terminal’s output as it arrives. Turn it on if you use one.',
        keywords: 'accessibility voiceover nvda jaws orca',
      },
      'advanced.snippetsFolder': {
        label: 'Snippets folder',
        help: 'A folder you can see and keep in git. Leave empty for the default.',
      },
    } satisfies Record<SettingId, { label: string; help?: string; keywords?: string }>,
    /** Labels of choice values. */
    options: {
      live: 'Live',
      manual: 'Manual',
      auto: 'The first one found',
      node: 'Node.js',
      bun: 'Bun',
      deno: 'Deno',
      block: 'Block',
      bar: 'Bar',
      underline: 'Underline',
      folder: 'The tab’s project folder',
      home: 'Your home folder',
    } as Record<string, string>,
    unreadable:
      'settings.json is not valid JSON, so the defaults are in use. Fix the file, or change any setting to replace it.',
    /** Notice when some stored values were not valid. */
    invalid: (ids: readonly string[]) =>
      `Some values in settings.json are not valid, so their defaults are in use: ${ids.join(', ')}.`,
    /** Notice when the settings file could not be saved. */
    saveFailed: (message: string) => `Could not save settings: ${message}`,
    /** Notice when an app file exists but could not be read at start. */
    readFailed: (name: string, message: string) =>
      `Could not read ${name} (${message}), so ${name} is not saved over until ${PRODUCT_NAME} restarts and can read it.`,
  },
} as const;

function stopText(reason: StopReason): string {
  switch (reason.kind) {
    case 'user':
      return 'Stopped.';
    case 'timeout':
      return `Stopped: still running after ${reason.limitMs} ms. Look for a loop that never ends or a promise that never settles.`;
    case 'flood':
      return `Stopped: the code wrote output faster than ${PRODUCT_NAME} can show it. Print less, or print less often.`;
    case 'crashed':
      return reason.exitCode === null
        ? 'The runtime exited unexpectedly.'
        : `The runtime exited unexpectedly with code ${reason.exitCode}.`;
  }
}

/**
 * A command title without the trailing "…" that says it opens more UI, for use
 * as the heading of that UI (a sheet or a settings row).
 * @param title the command title
 */
export function plainTitle(title: string): string {
  return title.replace(/…$/, '');
}
