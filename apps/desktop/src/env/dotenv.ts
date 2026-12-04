// dotenv.ts: reads and writes environment variables in `.env` syntax.
//
// Why it exists: global and per-tab variables are edited as `NAME=value` lines,
// and a project's `.env` file is loaded with the same rules (BUILD_BRIEF
// section 3.2). The rules are the common subset every dotenv tool agrees on:
// `#` comments, an optional `export`, and single- or double-quoted values,
// where double quotes understand `\n`, `\"` and `\\`.
// Talks to: nothing. Used by the controller (merging for a run) and the
// environment editor.

/** Environment variables as `[name, value]` pairs, in the order written. */
export type EnvVars = [string, string][];

/** What parsing found. */
export interface ParsedEnv {
  /** The variables, last one winning when a name repeats. */
  vars: EnvVars;
  /** 1-based lines that are neither a variable, a comment nor blank. */
  badLines: number[];
}

const LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/;

/**
 * Parses `.env` text.
 * @param text the file or editor text
 */
export function parseDotenv(text: string): ParsedEnv {
  const vars: EnvVars = [];
  const badLines: number[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (/^\s*(#.*)?$/.test(line)) return;
    const match = LINE.exec(line);
    const value = match ? unquote(match[2]) : null;
    if (!match || value === null) badLines.push(index + 1);
    else vars.push([match[1], value]);
  });
  return { vars: mergeEnv(vars), badLines };
}

/** The value as written after `=`, or null when a quote is not closed. */
function unquote(raw: string): string | null {
  const quote = raw[0];
  if (quote === "'" || quote === '"') {
    // A double-quoted value ends at the first quote that is not escaped.
    const match = (quote === '"' ? /^"((?:\\.|[^"\\])*)"(.*)$/ : /^'([^']*)'(.*)$/).exec(raw);
    if (!match || !/^\s*(#.*)?$/.test(match[2])) return null;
    const inner = match[1];
    return quote === "'" ? inner : inner.replace(/\\([n"\\])/g, (_, c) => (c === 'n' ? '\n' : c));
  }
  // Unquoted: a ` #` starts a comment.
  return raw.replace(/\s+#.*$/, '');
}

/**
 * Writes variables as `.env` lines, quoting values that need it.
 * @param vars the variables
 */
export function formatDotenv(vars: EnvVars): string {
  return vars
    .map(([name, value]) => {
      const plain = /^[^\s"'#\\]*$/.test(value);
      const quoted = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
      return `${name}=${plain ? value : `"${quoted}"`}`;
    })
    .join('\n');
}

/**
 * Combines layers of variables; a later layer's value wins, at the place the
 * name first appeared.
 * @param layers from weakest to strongest
 */
export function mergeEnv(...layers: EnvVars[]): EnvVars {
  const merged = new Map<string, string>();
  for (const layer of layers) for (const [name, value] of layer) merged.set(name, value);
  return [...merged];
}
