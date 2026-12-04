// entry.test.ts: how each kind of console row reads.

import { describe, expect, it } from 'vitest';
import type { ConsoleEntry, RunData } from '../state/run';
import { error, num, str } from '../test/build';
import { describeEntry } from './entry';

const run = { stop: { kind: 'timeout', limitMs: 5000 } } as RunData;
const entry = (method: string, rest: Partial<ConsoleEntry> = {}): ConsoleEntry => ({
  id: 1,
  method,
  line: 1,
  args: [str('hi'), num(2)],
  text: null,
  error: null,
  depth: 0,
  ...rest,
});

describe('describeEntry', () => {
  it.each([
    ['log', 'plain'],
    ['warn', 'warning'],
    ['debug', 'muted'],
    ['error', 'error'],
  ])('gives %s the %s tone', (method, tone) => {
    expect(describeEntry(entry(method), run)).toEqual({ text: 'hi 2', tone });
  });

  it('reads exceptions, raw output and stop notices', () => {
    expect(describeEntry(entry('error', { error: error(3, 'bad') }), run).text).toBe(
      'TypeError: bad',
    );
    expect(describeEntry(entry('stderr', { text: 'oops' }), run)).toEqual({
      text: 'oops',
      tone: 'warning',
    });
    expect(describeEntry(entry('stdout', { text: 'out' }), run)).toEqual({
      text: 'out',
      tone: 'plain',
    });
    const stopped = describeEntry(entry('stopped'), run);
    expect(stopped.tone).toBe('error');
    expect(stopped.text).toContain('5000 ms');
    expect(describeEntry(entry('stopped'), { stop: { kind: 'user' } } as RunData).tone).toBe(
      'muted',
    );
  });
});
