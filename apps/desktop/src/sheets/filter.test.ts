// filter.test.ts: words in any order, or initials.

import { describe, expect, it } from 'vitest';
import { matchesQuery } from './filter';

describe('matchesQuery', () => {
  it('finds titles by words in any order, by initials, and everything when empty', () => {
    expect(matchesQuery('New tab', 'tab new')).toBe(true);
    expect(matchesQuery('New tab', 'NT')).toBe(true);
    expect(matchesQuery('Show the inspector', 'sti')).toBe(true);
    expect(matchesQuery('New tab', '')).toBe(true);
    expect(matchesQuery('New tab', 'close')).toBe(false);
    expect(matchesQuery('New tab', 'tn')).toBe(false);
  });
});
