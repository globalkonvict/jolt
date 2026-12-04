// store.test.ts: the store only notifies on real changes, and the hook cannot loop.

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createStore, useStore } from './store';

describe('createStore', () => {
  it('notifies listeners on change, not on a no-op, and stops after unsubscribe', () => {
    const store = createStore({ n: 1 });
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.update((s) => s);
    expect(listener).not.toHaveBeenCalled();
    store.update((s) => ({ n: s.n + 1 }));
    expect(store.get().n).toBe(2);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    store.update(() => ({ n: 9 }));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('useStore', () => {
  it('keeps a selector that builds a new array from looping, and still sees changes', () => {
    const store = createStore<Record<string, string[] | undefined>>({});
    const { result } = renderHook(() => useStore(store, (all) => all.tab ?? []));
    expect(result.current).toEqual([]);
    act(() => store.update(() => ({ tab: ['zod'] })));
    expect(result.current).toEqual(['zod']);
  });
});
