// listing.test.ts: the landing page's listings show what the app shows for the recorded runs.

import { describe, expect, it } from 'vitest';
import { listing, recordedRuntime } from './listing';

describe('listing', () => {
  it('puts each value beside the line that produced it', () => {
    const lines = listing('welcome');
    expect(lines[2]).toMatchObject({ number: 3, code: 'greeting.toUpperCase();' });
    expect(lines[2].results[0]).toEqual({ kind: 'value', text: '"HELLO, WORLD"', count: null });
    expect(lines[0].results[0]).toBeNull();
  });

  it('shows the last value of a loop line and how many there were', () => {
    const loop = listing('welcome')[14];
    expect(loop.results[0]).toMatchObject({ kind: 'value', text: '30', count: 3 });
  });

  it('marks lines where runtimes answer differently', () => {
    const lines = listing('compare', ['node', 'bun', 'deno']);
    const runtime = lines.find((l) => l.code === 'runtime;');
    expect(runtime?.differs).toBe(true);
    expect(runtime?.results.map((r) => r?.text)).toEqual(['"node"', '"bun"', '"deno"']);
    expect(lines.find((l) => l.code === '[1, 2, 3].at(-1);')?.differs).toBe(false);
  });

  it('names the recorded runtime and its version', () => {
    expect(recordedRuntime('node')).toMatchObject({ name: 'Node.js' });
    expect(recordedRuntime('node').version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(() => recordedRuntime('nope')).toThrow('No recorded runtime');
  });

  it('refuses a snippet that was never recorded', () => {
    expect(() => listing('nope')).toThrow('No recording');
  });
});
