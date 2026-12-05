// release.ts: whether Jolt has a release yet, read from the changelog.
//
// Why it exists: the download page says "coming soon" until a release exists
// (BUILD_BRIEF section 12). A release is a version section in CHANGELOG.md
// (docs/how-to/cut-a-release.md), so the page changes by itself at the first
// release, with no setting to remember.
// Talks to: `CHANGELOG.md`.

/**
 * The newest released version in a Keep a Changelog file, or null before the first release.
 * @param changelog the changelog's text
 */
export function latestRelease(changelog: string): string | null {
  return /^## \[(\d+\.\d+\.\d+[^\]]*)\]/m.exec(changelog)?.[1] ?? null;
}
