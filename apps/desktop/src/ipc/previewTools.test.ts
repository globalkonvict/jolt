// previewTools.test.ts: the browser preview's stand-ins behave like the real commands.

import type { Progress } from '@jolt/protocol/ipc';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runtime } from '../test/build';
import { previewTools } from './previewTools';
import { memoryStorage } from './storedFiles';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('previewTools', () => {
  it('adds, replaces and removes packages', async () => {
    const tools = previewTools([runtime()], memoryStorage(), false, 0);
    const change = tools.changePackages('install', ['zod', 'lodash@4'], false, 'node');
    await vi.runAllTimersAsync();
    await change;
    expect((await tools.packages()).map((p) => p.name)).toEqual(['lodash', 'zod']);
    const remove = tools.changePackages('remove', ['zod'], false, 'node');
    await vi.runAllTimersAsync();
    await remove;
    expect((await tools.packages()).map((p) => p.name)).toEqual(['lodash']);
  });

  it('finds packages by part of their name', async () => {
    const tools = previewTools([runtime()], memoryStorage(), false, 0);
    const found = tools.searchPackages(' LODA ');
    await vi.runAllTimersAsync();
    expect((await found).map((p) => p.name)).toEqual(['lodash', 'lodash-es']);
  });

  it('plays the install phases, then reports the runtimes', async () => {
    const tools = previewTools([runtime()], memoryStorage(), true, 10);
    expect(await tools.runtimes([])).toEqual([]);
    const seen: Progress['phase'][] = [];
    const install = tools.installNode((p) => seen.push(p.phase));
    await vi.runAllTimersAsync();
    expect(await install).toContain('node');
    expect(seen[0]).toBe('checking');
    expect(seen.at(-1)).toBe('unpacking');
    expect(seen).toContain('downloading');
    expect(await tools.runtimes([])).toEqual([runtime()]);
  });

  it('stops an install that is cancelled', async () => {
    const tools = previewTools([runtime()], memoryStorage(), true, 10);
    const install = tools.installNode(() => {});
    const outcome = install.catch((error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(25);
    await tools.cancelInstall();
    await vi.runAllTimersAsync();
    expect(await outcome).toBe('Cancelled.');
    expect(await tools.runtimes([])).toEqual([]);
  });
});
