// completion.test.ts: members are offered after a dot, whatever is left of it.

import { CompletionContext } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { memberCompletions } from './completion';

/** The labels offered at the end of `doc`, or null when nothing is. */
function labels(doc: string): string[] | null {
  const state = EditorState.create({ doc, extensions: javascript({ typescript: true }) });
  const result = memberCompletions(new CompletionContext(state, doc.length, false));
  return result ? result.options.map((option) => option.label) : null;
}

describe('memberCompletions', () => {
  it.each([
    ['[].p', 'push'],
    ['[].', 'pop'],
    ["'a'.", 'toUpperCase'],
    ['`a`.', 'padStart'],
    ['/a/.', 'test'],
    ['(1).', 'toFixed'],
    ['const xs = [1, 2]\nxs.', 'push'],
    ['const user = { name: "a", tags: [] }\nuser.', 'name'],
    ['const user = { name: "a", tags: [] }\nuser.tags.', 'push'],
    ['new Map().', 'set'],
    ['"a,b".split(",").map((s) => s).', 'join'],
    ['let s: string\ns.', 'trim'],
    ['function f(m: Map<string, number>) { m.', 'get'],
    ['Math.max(1, 2).', 'toFixed'],
    ['Object.keys({}).', 'forEach'],
    ['fetch("x").', 'then'],
    ['Array.from("ab").', 'includes'],
    ['Math.', 'max'],
    ['[].length.', 'toFixed'],
  ])('%s offers %s', (doc, expected) => {
    expect(labels(doc)).toContain(expected);
  });

  it('lists an object literal’s own keys before inherited members', () => {
    expect(labels('const o = { b: 1, a() {} }\no.')?.slice(0, 2)).toEqual(['b', 'a']);
  });

  it.each([
    ['unknown.'],
    ['const a = a.b\na.'],
    ['const String = () => 1\nString().'],
    ['const xs = []\nxs[0]'],
  ])('%s offers nothing', (doc) => {
    expect(labels(doc)).toBeNull();
  });
});
