// preview.mjs: turns any JavaScript value into a `Preview` (see @jolt/protocol).
//
// Why it exists: values cross a process boundary as JSON, so they must be
// depth-limited, cycle-safe and size-capped (BUILD_BRIEF section 6.3), and
// showing a value must never run the user's code, so getters are not called.
// Talks to: harness.mjs, which puts previews into events. Zero dependencies;
// it runs unchanged on Node.js, Bun and Deno.

import { isResponse, responsePreview } from './response.mjs';

/** @typedef {import('@jolt/protocol').Preview} Preview */
/** @typedef {import('@jolt/protocol').ErrorInfo} ErrorInfo */
/** @typedef {import('@jolt/protocol').FunctionFlavor} FunctionFlavor */

/** How much of a value one preview may show. */
export const LIMITS = Object.freeze({
  /** Containers nested deeper than this become `truncated`, with a handle. */
  depth: 3,
  /** Items shown per array, object, map or set before the rest is left out. */
  items: 100,
  /** Characters shown per string. */
  stringLength: 10_000,
  /** Values shown in one event in total, which bounds the event's structure. */
  nodes: 2_000,
  /**
   * Characters shown in one event in total. Even if every character needs a
   * 6-byte JSON escape this stays well under the supervisor's 1 MiB line limit.
   */
  chars: 100_000,
});

/** Values that were cut short, kept so the UI can ask for one more level. */
export class Handles {
  constructor() {
    /** @type {Map<number, object>} */
    this.byId = new Map();
    this.next = 1;
  }

  /**
   * Remembers a value and returns its handle.
   * @param {object} value
   * @returns {number}
   */
  add(value) {
    const id = this.next++;
    this.byId.set(id, value);
    return id;
  }

  /**
   * The value behind a handle, if it is known.
   * @param {number} id
   * @returns {object | undefined}
   */
  get(id) {
    return this.byId.get(id);
  }
}

/**
 * Makes a preview of `value`.
 * @param {unknown} value
 * @param {Handles} handles where truncated containers are remembered
 * @returns {Preview}
 */
export function preview(value, handles) {
  return walk(value, 0, budget(handles));
}

/**
 * Makes previews of several values that share one budget, such as the
 * arguments of one console call, so together they still fit in one event.
 * @param {unknown[]} values
 * @param {Handles} handles where truncated containers are remembered
 * @returns {Preview[]}
 */
export function previewAll(values, handles) {
  const state = budget(handles);
  return values.map((value) => walk(value, 0, state));
}

/**
 * @param {Handles} handles
 * @returns {State}
 */
function budget(handles) {
  return { nodes: LIMITS.nodes, chars: LIMITS.chars, ancestors: new Set(), handles };
}

/**
 * Describes a thrown value. Positions are filled in later by the supervisor.
 * @param {unknown} thrown
 * @param {{ chars: number }} [room] the event's character budget, shared with other values
 * @returns {ErrorInfo}
 */
export function errorInfo(thrown, room = { chars: LIMITS.chars }) {
  if (thrown instanceof Error) {
    return {
      name: text(safe(() => String(thrown.name), 'Error')),
      message: clip(
        safe(() => String(thrown.message), ''),
        room,
      ),
      stack: safe(() => (typeof thrown.stack === 'string' ? clip(thrown.stack, room) : null), null),
      line: null,
      column: null,
    };
  }
  return {
    name: 'Error',
    message: clip(
      safe(() => String(thrown), 'unprintable value'),
      room,
    ),
    stack: null,
    line: null,
    column: null,
  };
}

/**
 * @typedef {{ nodes: number, chars: number, ancestors: Set<object>, handles: Handles }} State
 */

/**
 * @param {unknown} value
 * @param {number} depth
 * @param {State} state
 * @returns {Preview}
 */
function walk(value, depth, state) {
  state.nodes--;
  switch (typeof value) {
    case 'undefined':
      return { kind: 'undefined' };
    case 'boolean':
      return { kind: 'boolean', value };
    case 'number':
      return { kind: 'number', value: Object.is(value, -0) ? '-0' : String(value) };
    case 'bigint':
      return { kind: 'bigint', value: value.toString() };
    case 'string':
      return { kind: 'string', value: clip(value, state), length: value.length };
    case 'symbol':
      return {
        kind: 'symbol',
        description: value.description === undefined ? null : text(value.description),
      };
    case 'function':
      return { kind: 'function', name: functionName(value), flavor: flavor(value) };
  }
  if (value === null) return { kind: 'null' };
  const object = /** @type {object} */ (value);
  if (state.ancestors.has(object)) return { kind: 'circular' };
  // Proxies and exotic host objects can throw from any inspection step.
  return safe(() => objectPreview(object, depth, state), {
    kind: 'other',
    description: 'unreadable value',
  });
}

/**
 * @param {object} value
 * @param {number} depth
 * @param {State} state
 * @returns {Preview}
 */
function objectPreview(value, depth, state) {
  if (value instanceof Date) {
    const time = value.getTime();
    return { kind: 'date', iso: Number.isNaN(time) ? null : value.toISOString() };
  }
  if (value instanceof RegExp)
    return { kind: 'regexp', source: text(value.source), flags: value.flags };
  if (value instanceof Error) return { kind: 'error', error: errorInfo(value, state) };
  if (value instanceof Promise) return { kind: 'promise', state: 'pending', value: null };
  // Only a response a line reports has its body read (harness.mjs).
  if (isResponse(value)) {
    return responsePreview(value, { state: 'notRead', reason: 'It is inside another value.' });
  }
  if (
    value instanceof WeakMap ||
    value instanceof WeakSet ||
    value instanceof ArrayBuffer ||
    value instanceof DataView
  ) {
    return { kind: 'other', description: constructorName(value) ?? 'Object' };
  }
  if (depth >= LIMITS.depth || state.nodes <= 0) {
    return { kind: 'truncated', summary: summary(value), handle: state.handles.add(value) };
  }
  state.ancestors.add(value);
  try {
    return container(value, depth + 1, state);
  } finally {
    state.ancestors.delete(value);
  }
}

/**
 * Arrays, typed arrays, maps, sets and plain objects: the values that hold others.
 * @param {object} value
 * @param {number} depth depth of the children
 * @param {State} state
 * @returns {Preview}
 */
function container(value, depth, state) {
  if (Array.isArray(value)) {
    const { items, more } = take(withHoles(value), depth, state);
    return {
      kind: 'array',
      length: value.length,
      items,
      handle: more ? state.handles.add(value) : null,
    };
  }
  if (ArrayBuffer.isView(value)) {
    const typed = /** @type {Iterable<number | bigint> & { length: number }} */ (
      /** @type {unknown} */ (value)
    );
    const { items, more } = take(typed, depth, state);
    return {
      kind: 'typedArray',
      constructor: constructorName(value) ?? 'TypedArray',
      length: typed.length,
      items,
      handle: more ? state.handles.add(value) : null,
    };
  }
  if (value instanceof Map) {
    const entries = [];
    let more = false;
    for (const [key, item] of Map.prototype.entries.call(value)) {
      if (entries.length >= LIMITS.items || state.nodes <= 0) {
        more = true;
        break;
      }
      entries.push({ key: walk(key, depth, state), value: walk(item, depth, state) });
    }
    return {
      kind: 'map',
      size: value.size,
      entries,
      handle: more ? state.handles.add(value) : null,
    };
  }
  if (value instanceof Set) {
    const { items, more } = take(Set.prototype.values.call(value), depth, state);
    return { kind: 'set', size: value.size, items, handle: more ? state.handles.add(value) : null };
  }
  return plainObject(value, depth, state);
}

/**
 * @param {object} value
 * @param {number} depth
 * @param {State} state
 * @returns {Preview}
 */
function plainObject(value, depth, state) {
  const entries = [];
  let more = false;
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable) continue;
    if (entries.length >= LIMITS.items || state.nodes <= 0) {
      more = true;
      break;
    }
    const name = typeof key === 'symbol' ? `Symbol(${key.description ?? ''})` : key;
    const isAccessor = descriptor.get !== undefined || descriptor.set !== undefined;
    /** @type {Preview} */
    const shown = isAccessor ? { kind: 'getter' } : walk(descriptor.value, depth, state);
    entries.push({ key: text(name), value: shown });
  }
  return {
    kind: 'object',
    constructor: constructorName(value),
    entries,
    handle: more ? state.handles.add(value) : null,
  };
}

/**
 * The first items of an iterable, within the limits.
 * @param {Iterable<unknown>} iterable
 * @param {number} depth
 * @param {State} state
 * @returns {{ items: Preview[], more: boolean }}
 */
function take(iterable, depth, state) {
  /** @type {Preview[]} */
  const items = [];
  for (const item of iterable) {
    if (items.length >= LIMITS.items || state.nodes <= 0) return { items, more: true };
    items.push(item === HOLE ? { kind: 'other', description: 'empty' } : walk(item, depth, state));
  }
  return { items, more: false };
}

/** Stands for an index an array has no item at, such as both ends of `[, 1, ,]`. */
const HOLE = Symbol('hole');

/**
 * The array's items in order, with `HOLE` where it has none. Iterating the
 * array itself would give `undefined` there, which is a different value.
 * @param {unknown[]} array
 */
function* withHoles(array) {
  for (let i = 0; i < array.length; i += 1) yield i in array ? array[i] : HOLE;
}

/**
 * Cuts `value` to the per-string limit and to what is left of the event's
 * character budget, and uses up that much of the budget.
 * @param {string} value
 * @param {{ chars: number }} room
 * @returns {string}
 */
function clip(value, room) {
  const limit = Math.max(0, Math.min(LIMITS.stringLength, room.chars));
  const shown = value.length > limit ? value.slice(0, limit) : value;
  room.chars -= shown.length;
  return text(shown);
}

/**
 * Replaces lone surrogates, which JSON can carry but Rust strings cannot.
 * @param {string} value
 * @returns {string}
 */
function text(value) {
  return value.toWellFormed();
}

/**
 * The name of an object's constructor, read without calling getters.
 * `null` for objects with no prototype, such as `Object.create(null)`.
 * @param {object} value
 * @returns {string | null}
 */
function constructorName(value) {
  const prototype = Object.getPrototypeOf(value);
  if (prototype === null) return null;
  const maker = Object.getOwnPropertyDescriptor(prototype, 'constructor')?.value;
  return typeof maker === 'function' ? functionName(maker) || 'Object' : 'Object';
}

/**
 * @param {Function} value
 * @returns {string}
 */
function functionName(value) {
  const name = Object.getOwnPropertyDescriptor(value, 'name')?.value;
  return typeof name === 'string' ? text(name) : '';
}

/**
 * @param {Function} value
 * @returns {FunctionFlavor}
 */
function flavor(value) {
  const tag = Object.prototype.toString.call(value);
  if (tag === '[object AsyncFunction]') return 'async';
  if (tag === '[object GeneratorFunction]') return 'generator';
  if (tag === '[object AsyncGeneratorFunction]') return 'asyncGenerator';
  const source = safe(() => Function.prototype.toString.call(value), '');
  return source.startsWith('class') ? 'class' : 'plain';
}

/**
 * @param {object} value
 * @returns {string}
 */
function summary(value) {
  if (Array.isArray(value)) return `Array(${value.length})`;
  if (value instanceof Map) return `Map(${value.size})`;
  if (value instanceof Set) return `Set(${value.size})`;
  return constructorName(value) ?? 'Object';
}

/**
 * Runs `read`, returning `fallback` if it throws.
 * @template T
 * @param {() => T} read
 * @param {T} fallback
 * @returns {T}
 */
function safe(read, fallback) {
  try {
    return read();
  } catch {
    return fallback;
  }
}
