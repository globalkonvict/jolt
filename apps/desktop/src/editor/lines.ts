// lines.ts: where each line went after an edit.
//
// Why it exists: results are keyed by line number. Between an edit and the
// next run, results must follow their lines (insert a line above, and the
// values below move down with their code) and disappear with deleted lines,
// or they would sit beside the wrong code (BUILD_BRIEF section 2, rule 5).
// Talks to: CodeMirror's `ChangeSet` and `Text`.

import type { ChangeSet, Text } from '@codemirror/state';

/**
 * Returns a function from an old 1-based line number to its new number after
 * `changes`, or null when the whole line, with its line break, was deleted.
 * @param before the document before the edit
 * @param after the document after the edit
 * @param changes the edit
 */
export function lineMapper(
  before: Text,
  after: Text,
  changes: ChangeSet,
): (line: number) => number | null {
  const deleted: [number, number][] = [];
  changes.iterChangedRanges((fromA, toA) => {
    if (toA > fromA) deleted.push([fromA, toA]);
  });
  return (line) => {
    if (line < 1 || line > before.lines) return null;
    const { from, to } = before.line(line);
    const end = Math.min(to + 1, before.length);
    if (end > from && deleted.some(([a, b]) => a <= from && b >= end)) return null;
    // Text typed at the start of a line belongs to that line, so the line moves after it.
    return after.lineAt(changes.mapPos(from, 1)).number;
  };
}
