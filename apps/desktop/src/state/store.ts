// store.ts: the one tiny store helper the app uses for shared state (ADR 0004).
//
// Why it exists: React re-renders every consumer of a context on any change,
// and run events arrive many times a second. A store with selectors lets each
// component re-render only when the slice it reads changes.
// Talks to: React's `useSyncExternalStore`. Used by every module in `state/`.

import { useRef, useSyncExternalStore } from 'react';

/** A value that components and plain code can read, update and subscribe to. */
export interface Store<T> {
  /** The current value. */
  get(): T;
  /** Replaces the value with `update(current)` and notifies subscribers if it changed. */
  update(update: (current: T) => T): void;
  /** Calls `listener` after every change; returns a function that unsubscribes. */
  subscribe(listener: () => void): () => void;
}

/**
 * Creates a store holding `initial`.
 * @param initial the starting value
 */
export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    update(update) {
      const next = update(value);
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Reads a slice of a store in a component and re-renders when that slice changes.
 * The slice is kept until the store value or the selector changes, so a
 * selector that builds a new object (`?? []`) cannot make React loop.
 * @param store the store to read
 * @param select picks the slice this component needs
 */
export function useStore<T, S>(store: Store<T>, select: (value: T) => S): S {
  const last = useRef<{ value: T; select: (value: T) => S; slice: S } | null>(null);
  return useSyncExternalStore(store.subscribe, () => {
    const value = store.get();
    const kept = last.current;
    if (kept && kept.value === value && kept.select === select) return kept.slice;
    const slice = select(value);
    last.current = { value, select, slice };
    return slice;
  });
}
