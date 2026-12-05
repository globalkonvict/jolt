// missing.test.ts: finding the imports of packages that are not installed.

import { Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { missingImports } from './missing';

describe('missingImports', () => {
  it('finds a missing package after from, import and require, and paths inside it', () => {
    const code = [
      "import { z } from 'zod';",
      'import "zod/v4";',
      "const _ = require ( 'lodash' );",
      "const d = await import('date-fns/format');",
      "const s = 'zod';",
      "import x from 'zodiac';",
    ].join('\n');
    const doc = Text.of(code.split('\n'));
    const found = missingImports(doc, ['zod', 'lodash', 'date-fns']);
    expect(found.map((f) => [f.name, code.slice(f.from, f.to)])).toEqual([
      ['zod', 'zod'],
      ['zod', 'zod/v4'],
      ['lodash', 'lodash'],
      ['date-fns', 'date-fns/format'],
    ]);
  });

  it('finds nothing when nothing is missing', () => {
    expect(missingImports(Text.of(["import 'zod';"]), [])).toEqual([]);
  });
});
