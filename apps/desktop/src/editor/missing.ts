// missing.ts: marks the import of a package that is not installed, on its own line.
//
// Why it exists: the missing-package prompt sits in the console bar (M3 shape
// brief); the M5 critique asked for a mark where the eye already is, on the
// import itself. The names come from the run (the engine reported them); this
// finds where each one is imported by its quoted specifier and underlines it
// in amber, with a title saying where to install it.
// Talks to: CodeMirror; `Editor.tsx` sends the names, `extensions.ts` adds the field.

import { StateEffect, StateField, type Text } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView } from '@codemirror/view';
import { strings } from '../strings';

/** Replaces the names of the packages that are imported but not installed. */
export const setMissing = StateEffect.define<readonly string[]>();

// A specifier right after `from`, `import` or `require(` / `import(`: 'zod', "zod/v4".
const SPECIFIER = /\b(?:from|import|require\s*\(|import\s*\()\s*(['"])([^'"\n]+)\1/g;

/**
 * Where each missing package is imported in `doc`, as document offsets of the
 * specifier without its quotes.
 * @param doc the code
 * @param names the missing packages
 */
export function missingImports(
  doc: Text,
  names: readonly string[],
): { from: number; to: number; name: string }[] {
  if (names.length === 0) return [];
  const found = [];
  for (const match of doc.toString().matchAll(SPECIFIER)) {
    const specifier = match[2];
    const name = names.find((n) => specifier === n || specifier.startsWith(`${n}/`));
    if (!name) continue;
    const from = match.index + match[0].length - specifier.length - 1;
    found.push({ from, to: from + specifier.length, name });
  }
  return found;
}

function marks(doc: Text, names: readonly string[]): DecorationSet {
  return Decoration.set(
    missingImports(doc, names).map(({ from, to, name }) =>
      Decoration.mark({
        class: 'cm-missing',
        attributes: { title: strings.packages.missingMark(name) },
      }).range(from, to),
    ),
  );
}

/** The missing names and their marks, found again after each edit while any are missing. */
export const missingField = StateField.define<{ names: readonly string[]; marks: DecorationSet }>({
  create: () => ({ names: [], marks: Decoration.none }),
  update(value, tr) {
    let names = value.names;
    for (const effect of tr.effects) if (effect.is(setMissing)) names = effect.value;
    if (names === value.names && !tr.docChanged) return value;
    return { names, marks: marks(tr.state.doc, names) };
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.marks),
});
