// filter.ts: matches what someone typed against a title, by words or initials.
//
// Why it exists: the palette and the snippets list both narrow a list as you
// type. "new tab", "tab new" and "nt" all find "New tab".
// Talks to: nothing.

/**
 * Whether `query` finds `title`: every typed word appears in it, or the
 * typed letters start the title's word initials.
 * @param title the text to search, such as a command title
 * @param query what was typed
 */
export function matchesQuery(title: string, query: string): boolean {
  const text = title.toLowerCase();
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  if (words.every((word) => text.includes(word))) return true;
  const initials = text
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => w[0])
    .join('');
  return words.length === 1 && initials.startsWith(words[0]);
}
