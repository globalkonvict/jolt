// kept.test.ts: selections kept for a benchmark, made with the keyboard.

import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it } from 'vitest';
import { clearKept, keepSelection, keptField, keptSpans } from './kept';
import { casesFrom } from './program';

let view: EditorView | null = null;
afterEach(() => view?.destroy());

function editor(doc: string, anchor: number, head: number): EditorView {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: EditorSelection.single(anchor, head),
      extensions: [keptField, EditorState.allowMultipleSelections.of(true)],
    }),
  });
  return view;
}

describe('kept selections', () => {
  it('keeps a selection, frees the cursor, and benchmarks it beside the next selection', () => {
    const doc = 'const a = 1;\na + 1;\na * 2;\n';
    const v = editor(doc, 13, 19);
    keepSelection(v);
    expect(v.state.selection.main.empty).toBe(true);
    expect(keptSpans(v.state)).toEqual([{ from: 13, to: 19 }]);
    // Selecting the same piece again does not count it twice.
    v.dispatch({
      selection: EditorSelection.create([
        EditorSelection.range(20, 26),
        EditorSelection.range(13, 19),
      ]),
    });
    expect(casesFrom(v.state)).toEqual([
      { line: 2, endLine: 2, text: 'a + 1;' },
      { line: 3, endLine: 3, text: 'a * 2;' },
    ]);
  });

  it('follows edits, leaves out emptied pieces, and ignores an empty selection', () => {
    const v = editor('x;\ny;\n', 3, 5);
    keepSelection(v);
    v.dispatch({ changes: { from: 0, insert: '// first\n' } });
    expect(keptSpans(v.state)).toEqual([{ from: 12, to: 14 }]);
    v.dispatch({ changes: { from: 12, to: 14 } });
    expect(keptSpans(v.state)).toEqual([]);
    keepSelection(v);
    expect(keptSpans(v.state)).toEqual([]);
  });

  it('forgets every kept piece when cleared', () => {
    const v = editor('x;\ny;\n', 0, 2);
    keepSelection(v);
    clearKept(v);
    expect(keptSpans(v.state)).toEqual([]);
  });

  it('forgets the kept pieces when kept again with nothing selected, so a stray press can be undone', () => {
    const v = editor('x;\ny;\n', 0, 2);
    keepSelection(v);
    expect(keptSpans(v.state)).toHaveLength(1);
    keepSelection(v);
    expect(keptSpans(v.state)).toEqual([]);
  });
});
