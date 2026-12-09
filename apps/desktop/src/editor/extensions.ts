// extensions.ts: the CodeMirror setup for Jolt's editor.
//
// Why it exists: CodeMirror 6 is assembled from extensions (BUILD_BRIEF
// section 4.1 picks it over Monaco for size). This file lists the ones Jolt
// uses, the theme that maps the editor onto Jolt's tokens, and the state Jolt
// adds: logpoints (a gutter), lines marked as errors, the imports of missing
// packages (`missing.ts`), room under lines whose history is open (`history.ts`)
// and selections kept for a benchmark (`bench/kept.ts`).
// Talks to: CodeMirror packages; the theme's `--color-*` and `--syntax-*` tokens.

import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { EditorState, type Extension, RangeSet, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  GutterMarker,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  placeholder,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { keptField } from '../bench/kept';
import { strings } from '../strings';
import { historyField } from './history';
import { missingField } from './missing';
import { settingsCompartment } from './settings';

/** Replaces the set of logpoint lines. */
export const setLogpoints = StateEffect.define<number[]>();
/** Replaces the set of lines marked as errors. */
export const setErrorLines = StateEffect.define<number[]>();

class LogpointMarker extends GutterMarker {
  override toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-logpoint';
    dot.title = strings.editor.logpoint;
    return dot;
  }
}
const logpointMarker = new LogpointMarker();

/** Positions of logpoint line starts, kept in step with edits by CodeMirror. */
const logpointField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setLogpoints)) {
        const doc = tr.state.doc;
        const ranges = effect.value
          .filter((line) => line >= 1 && line <= doc.lines)
          .map((line) => logpointMarker.range(doc.line(line).from));
        return RangeSet.of(ranges, true);
      }
    }
    return set.map(tr.changes);
  },
});

const errorLine = Decoration.line({ class: 'cm-errorLine' });
// The wavy underline starts at the code, not under the indentation.
const errorText = Decoration.mark({ class: 'cm-errorText' });
const errorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setErrorLines)) {
        const doc = tr.state.doc;
        const ranges = effect.value
          .filter((line) => line >= 1 && line <= doc.lines)
          .flatMap((number) => {
            const line = doc.line(number);
            const start = line.from + (line.text.length - line.text.trimStart().length);
            return start < line.to
              ? [errorLine.range(line.from), errorText.range(start, line.to)]
              : [errorLine.range(line.from)];
          });
        return Decoration.set(ranges, true);
      }
    }
    return set.map(tr.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.operatorKeyword], color: 'var(--syntax-keyword)' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], color: 'var(--syntax-string)' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--syntax-number)' },
  { tag: tags.comment, color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--syntax-type)' },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: 'var(--syntax-function)',
    fontWeight: '700',
  },
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: 'var(--syntax-property)' },
  { tag: [tags.punctuation, tags.bracket, tags.operator], color: 'var(--syntax-punctuation)' },
  { tag: tags.invalid, color: 'var(--color-error)' },
]);

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--color-ground)', color: 'var(--color-ink)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': {
    fontFamily: 'var(--font-code)',
    fontSize: 'var(--code-size)',
    lineHeight: 'var(--code-line)',
  },
  '.cm-content': { padding: 'var(--space-2) 0', caretColor: 'var(--color-ink)' },
  // The theme's glow (global.css), set on every token: Chromium and WebKit resolve a `currentColor`
  // glow where it is declared, so an inherited one would glow in the line's colour, not the token's.
  '.cm-content, .cm-content *': { textShadow: 'var(--code-glow)' },
  // 4px here plus 4px of gutter padding: the code keeps a gap from the line numbers when scrolled sideways.
  '.cm-line': { padding: '0 var(--space-3) 0 var(--space-1)' },
  '.cm-cursor': { borderLeftColor: 'var(--color-ink)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--color-selection) !important',
  },
  '.cm-activeLine': { backgroundColor: 'var(--color-active-line)' },
  '.cm-gutters': {
    backgroundColor: 'var(--color-ground)',
    color: 'var(--color-ink-muted)',
    border: 'none',
    paddingRight: 'var(--space-1)',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--color-active-line)',
    color: 'var(--color-ink)',
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 var(--space-1) 0 var(--space-2)' },
  '.cm-logpoints': { width: '14px', cursor: 'pointer' },
  '.cm-logpoint': {
    display: 'inline-block',
    width: '8px',
    height: '8px',
    marginLeft: '3px',
    borderRadius: '50%',
    backgroundColor: 'var(--color-accent)',
  },
  '.cm-errorLine': { backgroundColor: 'var(--color-error-ground)' },
  '.cm-errorText': {
    textDecoration: 'underline wavy var(--color-error)',
    textDecorationSkipInk: 'none',
    textUnderlineOffset: '4px',
  },
  '.cm-matchingBracket': {
    outline: '1px solid var(--color-rule-strong)',
    backgroundColor: 'transparent',
  },
  '.cm-searchMatch': { backgroundColor: 'var(--color-selection)' },
  '.cm-placeholder': { color: 'var(--color-ink-muted)' },
  '.cm-missing': {
    textDecoration: 'underline wavy var(--color-warning)',
    textDecorationSkipInk: 'none',
    textUnderlineOffset: '4px',
  },
  // Room under a line whose history is open; the list itself is in the results column.
  '.cm-historyBand': { backgroundColor: 'var(--color-panel)' },
  // A selection kept for a benchmark looks selected, because it still is.
  '.cm-benchKept': { backgroundColor: 'var(--color-selection)' },
  '.cm-panels': { backgroundColor: 'var(--color-panel)', color: 'var(--color-ink)' },
  // Completion suggestions (the "Suggest completions" setting).
  '.cm-tooltip': {
    backgroundColor: 'var(--color-raised)',
    color: 'var(--color-ink)',
    border: 'var(--hairline) solid var(--color-rule-strong)',
    borderRadius: 'var(--radius-control)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {
    fontFamily: 'var(--font-code)',
    fontSize: 'var(--code-size)',
    maxHeight: '16em',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
    lineHeight: 'var(--code-line)',
    padding: '0 var(--space-2)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'var(--color-selection)',
    color: 'var(--color-ink)',
  },
  '.cm-completionDetail': { color: 'var(--color-ink-muted)', fontStyle: 'normal' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--color-accent)' },
  '.cm-completionIcon': { color: 'var(--color-ink-muted)', opacity: '1' },
});

/**
 * Everything the editor needs.
 * @param filename picks TypeScript or JavaScript highlighting by extension
 * @param onToggleLogpoint called with a 1-based line when its logpoint gutter is clicked
 */
export function editorExtensions(
  filename: string,
  onToggleLogpoint: (line: number) => void,
): Extension[] {
  const typescript = !/\.(m|c)?jsx?$/.test(filename);
  return [
    logpointField,
    errorField,
    missingField,
    historyField,
    gutter({
      class: 'cm-logpoints',
      markers: (view) => view.state.field(logpointField),
      initialSpacer: () => logpointMarker,
      domEventHandlers: {
        mousedown(view, block) {
          onToggleLogpoint(view.state.doc.lineAt(block.from).number);
          return true;
        },
      },
    }),
    // Line numbers, tab width and wrapping come from settings (`settings.ts`).
    settingsCompartment.of([]),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    // Several selections at once (Mod-drag adds one), which benchmark mode compares,
    // plus the ones kept by keyboard (`bench/kept.ts`).
    EditorState.allowMultipleSelections.of(true),
    keptField,
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    // A new, empty tab says what to do instead of showing nothing.
    placeholder(strings.editor.placeholder),
    javascript({ typescript, jsx: true }),
    syntaxHighlighting(highlight),
    theme,
    EditorView.contentAttributes.of({
      'aria-label': strings.editor.label,
      'aria-description': strings.editor.leaveHint,
      // Already tabbable as contenteditable; explicit so checkers see the scroll area has focusable content.
      tabindex: '0',
    }),
    keymap.of([
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
  ];
}
