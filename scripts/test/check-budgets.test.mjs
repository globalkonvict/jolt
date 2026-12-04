// Tests for scripts/check-budgets.mjs (which files count as the initial load).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialFiles } from '../check-budgets.mjs';

test('counts the entry and its static imports, not dynamic imports', () => {
  const manifest = {
    'index.html': {
      file: 'assets/index.js',
      isEntry: true,
      imports: ['_shared.js'],
      dynamicImports: ['src/ipc/preview.ts'],
    },
    '_shared.js': { file: 'assets/shared.js', imports: ['index.html'] },
    'src/ipc/preview.ts': { file: 'assets/preview.js', isDynamicEntry: true },
    'font.woff2': { file: 'assets/font.woff2' },
  };
  assert.deepEqual(initialFiles(manifest).sort(), ['assets/index.js', 'assets/shared.js']);
});
