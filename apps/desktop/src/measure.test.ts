// measure.test.ts: measurement reads only a line's current result, never a stale one.

import { describe, expect, it } from 'vitest';
import { currentResult } from './measure';

describe('currentResult', () => {
  it('reads the shown text of a line, and nothing while it is outdated or missing', () => {
    const root = document.createElement('ul');
    root.innerHTML = `
      <li><button data-line="3" title="2002\nchanged since the last run"></button></li>
      <li data-outdated="true"><button data-line="4" title="7"></button></li>`;
    expect(currentResult(root, 3)).toBe('2002');
    expect(currentResult(root, 4)).toBeNull();
    expect(currentResult(root, 5)).toBeNull();
  });
});
