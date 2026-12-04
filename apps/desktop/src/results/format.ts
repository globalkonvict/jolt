// format.ts: turns a value preview into one line of text.
//
// Why it exists: the results column shows each value on one line, the way a
// JavaScript developer expects to read it (close to Node.js's `util.inspect`),
// and the CLI prints the same text (`crates/jolt-cli/src/format.rs`); the two
// follow the same rules so a value reads the same everywhere.
// Talks to: the generated `Preview` type only.

import type { FunctionFlavor, Preview } from '@jolt/protocol';

/**
 * Formats a preview on one line. Top-level strings are quoted unless `raw` is
 * set (console arguments print raw, as `console.log` does).
 * @param value the preview
 * @param raw print a top-level string without quotes
 */
export function formatPreview(value: Preview, raw = false): string {
  if (raw && value.kind === 'string') return oneLine(value.value);
  return inner(value);
}

/**
 * Formats console arguments the way `console.log` joins them.
 * @param args the arguments
 */
export function formatArgs(args: Preview[]): string {
  return args.map((arg) => formatPreview(arg, true)).join(' ');
}

function inner(value: Preview): string {
  switch (value.kind) {
    case 'undefined':
    case 'null':
      return value.kind;
    case 'boolean':
      return String(value.value);
    case 'number':
      return value.value;
    case 'bigint':
      return `${value.value}n`;
    case 'string': {
      const more = value.length - value.value.length;
      return `${JSON.stringify(value.value)}${more > 0 ? `… ${more} more characters` : ''}`;
    }
    case 'symbol':
      return `Symbol(${value.description ?? ''})`;
    case 'function':
      return functionText(value.name, value.flavor);
    case 'array':
      return list('', '[', ']', value.items.map(inner), value.length);
    case 'typedArray':
      return list(
        `${value.constructor}(${value.length}) `,
        '[',
        ']',
        value.items.map(inner),
        value.length,
      );
    case 'object': {
      const prefix =
        value.constructor === null
          ? '[Object: null prototype] '
          : value.constructor === 'Object'
            ? ''
            : `${value.constructor} `;
      const parts = value.entries.map((e) => `${key(e.key)}: ${inner(e.value)}`);
      // An object's full key count is unknown, so a cut object only says that more exist.
      if (value.handle !== null) parts.push('…');
      return list(prefix, '{', '}', parts, parts.length);
    }
    case 'map':
      return list(
        `Map(${value.size}) `,
        '{',
        '}',
        value.entries.map((e) => `${inner(e.key)} => ${inner(e.value)}`),
        value.size,
      );
    case 'set':
      return list(`Set(${value.size}) `, '{', '}', value.items.map(inner), value.size);
    case 'date':
      return value.iso ?? 'Invalid Date';
    case 'regexp':
      return `/${value.source}/${value.flags}`;
    case 'error':
      return `${value.error.name}: ${oneLine(value.error.message)}`;
    case 'promise':
      if (value.state === 'pending') return 'Promise { <pending> }';
      if (value.value === null) return 'Promise';
      return value.state === 'fulfilled'
        ? `Promise { ${inner(value.value)} }`
        : `Promise { <rejected> ${inner(value.value)} }`;
    case 'circular':
      return '[Circular]';
    case 'truncated':
      return `[${value.summary}]`;
    case 'getter':
      return '[Getter]';
    case 'other':
      return `[${value.description}]`;
    case 'response':
      // The status line only, as the CLI prints it; the inspector shows the rest.
      return `Response { ${[value.status, value.statusText, value.url].filter((p) => p !== '').join(' ')} }`;
  }
}

function functionText(name: string, flavor: FunctionFlavor): string {
  if (flavor === 'class') return name ? `[class ${name}]` : '[class (anonymous)]';
  const kind = {
    plain: 'Function',
    async: 'AsyncFunction',
    generator: 'GeneratorFunction',
    asyncGenerator: 'AsyncGeneratorFunction',
  }[flavor];
  return name ? `[${kind}: ${name}]` : `[${kind} (anonymous)]`;
}

/** Joins container parts, noting how many were left out. */
function list(prefix: string, open: string, close: string, parts: string[], total: number) {
  const shown = [...parts];
  const leftOut = total - parts.length;
  if (leftOut > 0) shown.push(`… ${leftOut} more`);
  return shown.length === 0
    ? `${prefix}${open}${close}`
    : `${prefix}${open} ${shown.join(', ')} ${close}`;
}

/** Object keys are bare when they are identifiers, quoted otherwise. */
function key(name: string): string {
  return /^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(name) || name.startsWith('Symbol(')
    ? name
    : JSON.stringify(name);
}

function oneLine(text: string): string {
  return text.replaceAll('\r', '\\r').replaceAll('\n', '\\n');
}
