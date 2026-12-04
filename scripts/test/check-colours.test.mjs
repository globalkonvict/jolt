// Tests for scripts/check-colours.mjs (no hard-coded colours in the frontend).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colourLiterals } from '../check-colours.mjs';

test('finds hex, functional and named colours in CSS declarations', () => {
  const css = '.a {\n  color: #fff;\n  background: rgb(0 0 0);\n  border-color: white;\n}';
  assert.deepEqual(colourLiterals(css, 'css'), [
    '2: color: #fff;',
    '3: background: rgb(0 0 0);',
    '4: border-color: white;',
  ]);
});

test('accepts tokens, keywords and comments', () => {
  const css =
    '.white-box {\n  color: var(--color-ink); /* not #fff */\n  background: transparent;\n}';
  assert.deepEqual(colourLiterals(css, 'css'), []);
});

test('looks only inside string literals in TypeScript', () => {
  const ts =
    "class A { #fade = 1 }\nconst c = '#ff0000';\n// '#000' in a comment\nconst s = `hsl(1 2% 3%)`;";
  assert.deepEqual(colourLiterals(ts, 'ts'), [
    "2: const c = '#ff0000';",
    '4: const s = `hsl(1 2% 3%)`;',
  ]);
});
