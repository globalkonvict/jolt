// release.test.ts: the download page knows when the first release exists.

import { describe, expect, it } from 'vitest';
import { latestRelease } from './release';

describe('latestRelease', () => {
  it('is null while only Unreleased exists', () => {
    expect(latestRelease('# Changelog\n\n## [Unreleased]\n\n### Added\n')).toBeNull();
  });

  it('is the first version section after Unreleased', () => {
    const text = '## [Unreleased]\n\n## [0.2.0] - 2027-02-01\n\n## [0.1.0] - 2027-01-15\n';
    expect(latestRelease(text)).toBe('0.2.0');
  });
});
