// store.test.ts: the store only notifies on real changes.

import { describe, expect, it, vi } from 'vitest';
import { createStore } from './store';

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
