// history.ts: makes room in the editor under lines whose history is open.
//
// Why it exists: a line that ran in a loop can list every value or print it
// produced, one per row, under the line in the results column (`History.tsx`).
// The results column must never cover the next line's result (DESIGN.md, the
// Shared Baseline Rule), so the editor itself grows: an empty block widget of
// that many code lines sits under the line, and the lines below move down with
// their results. The open lines live here, in the editor state, so they move
// with edits like any other position.
// Talks to: CodeMirror; the results column sends `setHistoryBands` and reads
// `historyBands`; `extensions.ts` adds the field.

import { type EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';

/** Replaces the open lines: each 1-based line with the number of code lines its band takes. */
export const setHistoryBands = StateEffect.define<readonly (readonly [number, number])[]>();

class Band extends WidgetType {
  constructor(readonly rows: number) {
    super();
  }

  override eq(other: Band) {
    return other.rows === this.rows;
  }

  override toDOM() {
    const band = document.createElement('div');
    band.className = 'cm-historyBand';
    // In code lines, so it follows the font size setting with the results column.
    band.style.height = `calc(var(--code-line) * ${this.rows})`;
    band.setAttribute('aria-hidden', 'true');
    return band;
  }
}

/** The bands, kept in step with edits by CodeMirror. */
export const historyField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(bands, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setHistoryBands)) continue;
      const doc = tr.state.doc;
      const ranges = effect.value
        .filter(([line, rows]) => line >= 1 && line <= doc.lines && rows > 0)
        .map(([line, rows]) =>
          Decoration.widget({ widget: new Band(rows), block: true, side: 1 }).range(
            doc.line(line).to,
          ),
        );
      return Decoration.set(ranges, true);
    }
    return bands.map(tr.changes);
  },
  // Block widgets change line heights, so they must come from a field, not a view plugin.
  provide: (field) => EditorView.decorations.from(field),
});

/**
 * The open lines and the code lines each band takes.
 * @param state the editor state
 */
export function historyBands(state: EditorState): Map<number, number> {
  const out = new Map<number, number>();
  const bands = state.field(historyField, false);
  if (!bands) return out;
  for (let cursor = bands.iter(); cursor.value; cursor.next()) {
    const widget = cursor.value.spec.widget as Band;
    out.set(state.doc.lineAt(cursor.from).number, widget.rows);
  }
  return out;
}
