// kept.ts: selections kept for a benchmark, so they can be made with the keyboard.
//
// Why it exists: benchmark mode compares several selections (ADR 0025). With the
// mouse, Mod-drag adds one. With the keyboard there was no way, because
// CodeMirror's Shift+arrow commands move every selection at once. "Keep
// selection for benchmark" stores the current selection here, marks it in the
// code like a selection, and leaves the cursor free to select the next piece.
// Talks to: CodeMirror's state and view; `program.ts` reads the kept ranges.

import { EditorSelection, type EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';

/** A piece of the code, as document offsets. */
export interface Span {
  /** Start offset. */
  from: number;
  /** End offset, after the last character. */
  to: number;
}

const keep = StateEffect.define<Span[]>();
const clear = StateEffect.define<null>();
const mark = Decoration.mark({ class: 'cm-benchKept' });

/** The kept selections, as marks that follow edits. Part of the editor's extensions. */
export const keptField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    let next = set.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(keep)) {
        next = next.update({ add: effect.value.map((s) => mark.range(s.from, s.to)), sort: true });
      } else if (effect.is(clear)) next = Decoration.none;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * Keeps the selected code for the next benchmark and collapses the selection to
 * its cursor. With nothing selected, it forgets the kept selections instead, so a
 * stray press can be taken back.
 * @param view the editor
 */
export function keepSelection(view: EditorView): void {
  const spans = view.state.selection.ranges
    .filter((range) => !range.empty)
    .map(({ from, to }) => ({ from, to }));
  if (spans.length === 0) {
    clearKept(view);
    return;
  }
  view.dispatch({
    effects: keep.of(spans),
    selection: EditorSelection.cursor(view.state.selection.main.head),
  });
}

/**
 * Forgets every kept selection, once a benchmark has used them.
 * @param view the editor
 */
export function clearKept(view: EditorView): void {
  view.dispatch({ effects: clear.of(null) });
}

/**
 * The kept selections, in document order. Edits can empty one; those are left out.
 * @param state the editor state
 */
export function keptSpans(state: EditorState): Span[] {
  const spans: Span[] = [];
  state.field(keptField, false)?.between(0, state.doc.length, (from, to) => {
    if (to > from) spans.push({ from, to });
  });
  return spans;
}
