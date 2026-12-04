// lines.test.ts: results follow their lines through edits.

import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { lineMapper } from './lines';

function mapAfter(doc: string, change: { from: number; to?: number; insert?: string }) {
  const state = EditorState.create({ doc });
  const tr = state.update({ changes: change });
  return lineMapper(state.doc, tr.state.doc, tr.changes);
}

describe('lineMapper', () => {
  const doc = 'a\nb\nc';

  it('moves lines below an inserted line down', () => {
    const map = mapAfter(doc, { from: 0, insert: 'new\n' });
    expect([1, 2, 3].map(map)).toEqual([2, 3, 4]);
  });

  it('drops a deleted line and moves the rest up', () => {
    const map = mapAfter(doc, { from: 2, to: 4 });
    expect([1, 2, 3].map(map)).toEqual([1, null, 2]);
  });

  it('keeps a line that was edited in place', () => {
    const map = mapAfter(doc, { from: 2, to: 3, insert: 'bee' });
    expect([1, 2, 3].map(map)).toEqual([1, 2, 3]);
  });

  it('maps lines outside the old document to null', () => {
    const map = mapAfter(doc, { from: 0, insert: 'x' });
    expect([0, 4].map(map)).toEqual([null, null]);
  });
});
