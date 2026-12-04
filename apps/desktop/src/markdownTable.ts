// markdownTable.ts: writes a markdown table the way the repository's formatter does.
//
// Why it exists: the generated references (shortcuts, settings) must pass the
// Biome format check unchanged, and Biome pads table columns.
// Talks to: nothing. Used by `commands/reference.ts` and `settings/reference.ts`.

/**
 * The lines of a markdown table with padded columns.
 * @param header the column titles
 * @param rows the cells, one array per row
 */
export function markdownTable(header: string[], rows: string[][]): string[] {
  const widths = header.map((_, i) => Math.max(...[header, ...rows].map((r) => r[i].length)));
  const line = (cells: string[]) => `| ${cells.map((c, i) => c.padEnd(widths[i])).join(' | ')} |`;
  return [line(header), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)];
}
