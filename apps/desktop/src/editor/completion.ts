// completion.ts: suggestions as you type, including the members after a dot.
//
// Why it exists: CodeMirror's `scopeCompletionSource` completes a dot only after a
// plain global path (`Math.`), so `[].`, `'text'.`, a local `const` or a call chain
// offered nothing. This guesses the value left of the dot from the syntax alone
// (literals, `new`, declarations, TypeScript annotations and well-known return
// values) and lists the members of a sample of that kind. It never runs the code.
// Talks to: the JavaScript syntax tree; `settings.ts` turns it on and off.

import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import {
  completionPath,
  javascriptLanguage,
  scopeCompletionSource,
} from '@codemirror/lang-javascript';
import { syntaxTree } from '@codemirror/language';
import type { EditorState, Extension } from '@codemirror/state';

type Node = ReturnType<typeof syntaxTree>['topNode'];

/**
 * Globals that Node.js, Bun and Deno all have, so completing one is never wrong.
 * The webview's own `globalThis` is not offered: most of it (`document`, `HTMLElement`)
 * does not exist where the code runs.
 */
const GLOBAL_NAMES = (
  'AbortController Array ArrayBuffer BigInt Blob Boolean DataView Date Error Headers Intl JSON ' +
  'Map Math Number Object Promise Proxy Reflect RegExp Request Response Set String Symbol ' +
  'TextDecoder TextEncoder URL URLSearchParams Uint8Array WeakMap WeakSet atob btoa ' +
  'clearInterval clearTimeout console crypto decodeURIComponent encodeURIComponent fetch ' +
  'isFinite isNaN parseFloat parseInt performance queueMicrotask setInterval setTimeout ' +
  'structuredClone'
).split(' ');

const GLOBALS: Record<string, unknown> = Object.fromEntries(
  GLOBAL_NAMES.filter((name) => name in globalThis).map((name) => [
    name,
    (globalThis as Record<string, unknown>)[name],
  ]),
);

const FUNCTION = () => {};
const PROMISE = Promise.resolve();
/** Stands for "the same kind as the receiver": `'a'.trim()` is a string, `[].slice()` an array. */
const SAME = Symbol('same');
const byName = (value: unknown, names: string) =>
  Object.fromEntries(names.split(' ').map((name) => [name, value]));

/** What well-known methods return whatever their arguments, used only when the receiver has the method. */
const RETURNS: Record<string, unknown> = {
  ...byName(
    SAME,
    'concat copyWithin fill filter flat reverse slice sort toReversed toSorted toSpliced with ' +
      'normalize padEnd padStart repeat replace replaceAll trim trimEnd trimStart ' +
      'toLowerCase toUpperCase toLocaleLowerCase toLocaleUpperCase',
  ),
  ...byName([], 'map flatMap split splice match'),
  ...byName(
    '',
    'join toString toFixed toPrecision toExponential toISOString toDateString toTimeString ' +
      'toUTCString toLocaleString toLocaleDateString toLocaleTimeString charAt substring stringify',
  ),
  ...byName(
    0,
    'indexOf lastIndexOf findIndex findLastIndex push unshift charCodeAt codePointAt ' +
      'localeCompare search getTime getFullYear getMonth getDate getDay getHours getMinutes ' +
      'getSeconds getMilliseconds now',
  ),
  ...byName(true, 'includes some every startsWith endsWith has test isArray isInteger'),
  ...byName(PROMISE, 'then catch finally'),
};

/** What calling a global by name returns. */
const CALLS: Record<string, unknown> = {
  String: '',
  Number: 0,
  Boolean: true,
  Array: [],
  Object: {},
  Date: '',
  parseInt: 0,
  parseFloat: 0,
  atob: '',
  btoa: '',
  encodeURIComponent: '',
  decodeURIComponent: '',
  fetch: PROMISE,
};

const PRIMITIVE_TYPES: Record<string, unknown> = { string: '', number: 0, boolean: true };

/** An object with the prototype `new Ctor()` would have, without calling the constructor. */
function instance(ctor: unknown): unknown {
  return typeof ctor === 'function' && ctor.prototype ? Object.create(ctor.prototype) : undefined;
}

/** Reads a property of a sample; getters on a bare prototype can throw. */
function member(value: unknown, name: string): unknown {
  if (value === undefined || value === null) return undefined;
  try {
    return Reflect.get(Object(value), name);
  } catch {
    return undefined;
  }
}

const text = (state: EditorState, node: Node) => state.sliceDoc(node.from, node.to);

/**
 * The last `const`, `let`, `var`, parameter or function named `name` that ends before `before`.
 * shortcut: ignores block scope and later reassignment; a type checker would be needed for those.
 */
function declaration(state: EditorState, name: string, before: number): Node | null {
  let found: Node | null = null;
  syntaxTree(state).iterate({
    to: before,
    enter: (ref) => {
      if (ref.name === 'VariableDefinition' && ref.to <= before && text(state, ref.node) === name)
        found = ref.node;
    },
  });
  return found;
}

/** A sample of what a TypeScript type annotation says: `string`, `T[]`, `Map<K, V>`. */
function typeValue(state: EditorState, type: Node | null): unknown {
  if (type?.name === 'ArrayType') return [];
  const named = type?.name === 'ParameterizedType' ? type.firstChild : type;
  if (named?.name !== 'TypeName') return undefined;
  const name = text(state, named);
  return name in PRIMITIVE_TYPES ? PRIMITIVE_TYPES[name] : instance(GLOBALS[name]);
}

/** A sample of the value a declared name holds, from its type annotation or initialiser. */
function definitionValue(state: EditorState, def: Node, depth: number): unknown {
  if (def.parent?.name === 'FunctionDeclaration') return FUNCTION;
  let next = def.nextSibling;
  if (next?.name === 'TypeAnnotation') {
    const typed = typeValue(state, next.lastChild);
    if (typed !== undefined) return typed;
    next = next.nextSibling;
  }
  return next?.name === 'Equals' ? sampleOf(state, next.nextSibling, depth + 1) : undefined;
}

/** An object with the keys of an object literal, and samples of their values where known. */
function objectValue(state: EditorState, node: Node, depth: number): object {
  const value = {};
  for (const prop of node.getChildren('Property')) {
    const key = prop.firstChild;
    if (key?.name !== 'PropertyDefinition') continue;
    const after = key.nextSibling;
    const sample =
      after?.name === 'ParamList'
        ? FUNCTION
        : after?.name === ':'
          ? sampleOf(state, prop.lastChild, depth + 1)
          : undefined;
    // defineProperty, so a key named `__proto__` cannot change the prototype.
    Object.defineProperty(value, text(state, key), { value: sample, enumerable: true });
  }
  return value;
}

/** A sample of what a call returns, or undefined when it cannot be known from the syntax. */
function callValue(state: EditorState, node: Node, depth: number): unknown {
  const callee = node.firstChild;
  if (callee?.name === 'VariableName') {
    const name = text(state, callee);
    return declaration(state, name, callee.from) ? undefined : CALLS[name];
  }
  if (callee?.name !== 'MemberExpression' || !callee.lastChild) return undefined;
  const receiver = sampleOf(state, callee.firstChild, depth + 1);
  const method = text(state, callee.lastChild);
  if (typeof member(receiver, method) !== 'function') return undefined;
  if (receiver === Math) return 0;
  if (receiver === Object && /^(keys|values|entries|getOwnPropertyNames)$/.test(method)) return [];
  if (receiver === Promise) return method === 'withResolvers' ? undefined : PROMISE;
  if (method === 'from' || method === 'of') return instance(receiver);
  const result = RETURNS[method];
  return result === SAME ? receiver : result;
}

/**
 * A sample value of the same kind as an expression, or undefined when unknown.
 * Depth stops `const a = a.b` from looking itself up for ever.
 */
function sampleOf(state: EditorState, node: Node | null, depth: number): unknown {
  if (!node || depth > 10) return undefined;
  switch (node.name) {
    case 'ArrayExpression':
      return [];
    case 'String':
    case 'TemplateString':
      return '';
    case 'Number':
      return text(state, node).endsWith('n') ? 0n : 0;
    case 'BooleanLiteral':
      return true;
    case 'RegExp':
      return /(?:)/;
    case 'ArrowFunction':
    case 'FunctionExpression':
      return FUNCTION;
    case 'ObjectExpression':
      return objectValue(state, node, depth);
    case 'ParenthesizedExpression':
      return sampleOf(state, node.firstChild?.nextSibling ?? null, depth + 1);
    case 'NewExpression': {
      const ctor = node.firstChild?.nextSibling;
      if (ctor?.name !== 'VariableName') return undefined;
      const name = text(state, ctor);
      return declaration(state, name, ctor.from) ? undefined : instance(GLOBALS[name]);
    }
    case 'VariableName': {
      const name = text(state, node);
      const def = declaration(state, name, node.from);
      return def ? definitionValue(state, def, depth) : GLOBALS[name];
    }
    case 'MemberExpression': {
      const prop = node.lastChild;
      if (prop?.name !== 'PropertyName') return undefined;
      return member(sampleOf(state, node.firstChild, depth + 1), text(state, prop));
    }
    case 'CallExpression':
      return callValue(state, node, depth);
    default:
      return undefined;
  }
}

/** Every named property of a value and its prototypes, nearest first. */
function membersOf(value: unknown): Completion[] {
  const options: Completion[] = [];
  const seen = new Set<string>();
  let obj: object | null = Object(value);
  for (let depth = 0; obj !== null; depth++, obj = Object.getPrototypeOf(obj)) {
    for (const name of Object.getOwnPropertyNames(obj)) {
      if (!/^[A-Za-z_$][\w$]*$/.test(name) || name.startsWith('__') || seen.has(name)) continue;
      seen.add(name);
      const fn = typeof Object.getOwnPropertyDescriptor(obj, name)?.value === 'function';
      const type = fn ? (/^[A-Z]/.test(name) ? 'class' : 'method') : 'property';
      options.push({ label: name, type, boost: -depth });
    }
  }
  return options;
}

/**
 * Completes the member after a dot, whatever is left of it: `[].p`, `'a'.`, `xs.`, `a.b().`.
 * @param context where completion was asked for
 */
export function memberCompletions(context: CompletionContext): CompletionResult | null {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  const typed = inner.name === 'PropertyName';
  const from = typed ? inner.from : context.pos;
  // `a[0]` is a MemberExpression too; only a dot asks for members.
  if (context.state.sliceDoc(from - 1, from) !== '.') return null;
  const access = inner.name === 'MemberExpression' ? inner : inner.parent;
  if (access?.name !== 'MemberExpression') return null;
  const value = sampleOf(context.state, access.firstChild, 0);
  if (value === undefined || value === null) return null;
  return { from, options: membersOf(value), validFor: /^[\w$]*$/ };
}

const globalNames = scopeCompletionSource(GLOBALS);

/** Names in the code, keywords and snippets (from `javascript()`), the shared globals and members. */
export const completion: Extension = [
  autocompletion(),
  javascriptLanguage.data.of({
    // Members after a dot are `memberCompletions`' job; this one offers the global names.
    autocomplete: (context: CompletionContext) =>
      completionPath(context)?.path.length ? null : globalNames(context),
  }),
  javascriptLanguage.data.of({ autocomplete: memberCompletions }),
];
