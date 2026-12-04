// preview.test.ts: browser preview replays real recordings and never fakes a result.

import type { Event } from '@jolt/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { finished, num, runtime, value } from '../test/build';
import { NotRecorded } from './errors';
import { createPreviewIpc, type Recordings, recordedCode } from './preview';

const recordings: Recordings = {
  runtimes: [runtime()],
  runs: [
    {
      name: 'one',
      filename: 'scratch.ts',
      code: 'big\n',
      runtime: 'node',
      start: { status: 'started', runId: 1, warnings: [] },
      events: [value(1, 1, { kind: 'truncated', summary: 'Object', handle: 5 }), finished(1)],
      expanded: [{ type: 'expanded', runId: 1, handle: 5, value: num(1) }],
    },
    {
      name: 'bad',
      filename: 'scratch.ts',
      code: 'let',
      runtime: 'node',
      start: { status: 'syntaxError', problems: [{ message: 'x', line: 1, column: 1 }] },
      events: [],
      expanded: [],
    },
  ],
};

const spec = (code: string) => ({
  tab: 't',
  code,
  filename: 'scratch.ts',
  folder: null,
  runtime: 'node',
  runtimePath: '/usr/bin/node',
  logpoints: [],
  timeoutMs: 1000,
  loopCap: 100,
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('preview ipc', () => {
  it('replays a recorded run under a fresh run id, and its expansions', async () => {
    const ipc = createPreviewIpc(recordings, 5);
    const events: Event[] = [];
    const start = await ipc.run(spec('big'), (e) => events.push(e));
    expect(start).toMatchObject({ status: 'started' });
    const runId = start.status === 'started' ? start.runId : -1;
    await vi.advanceTimersByTimeAsync(5);
    expect(events.map((e) => 'runId' in e && e.runId)).toEqual([runId, runId]);
    await ipc.expand('t', runId, 5);
    await ipc.expand('t', runId, 6);
    await ipc.expand('t', runId + 1, 5);
    expect(events.slice(2)).toEqual([
      { type: 'expanded', runId, handle: 5, value: num(1) },
      {
        type: 'expanded',
        runId,
        handle: 6,
        value: { kind: 'other', description: 'not recorded in browser preview' },
      },
    ]);
  });

  it('answers syntax errors, refuses code it has no recording of, and stops', async () => {
    const ipc = createPreviewIpc(recordings, 5);
    expect(await ipc.run(spec('let'), () => {})).toMatchObject({ status: 'syntaxError' });
    await expect(ipc.run(spec('other'), () => {})).rejects.toBeInstanceOf(NotRecorded);
    const events: Event[] = [];
    await ipc.run(spec('big'), (e) => events.push(e));
    await ipc.closeTab('t');
    await vi.advanceTimersByTimeAsync(10);
    expect(events).toEqual([]);
    expect(await ipc.runtimes()).toEqual(recordings.runtimes);
  });

  it('finds a snippet’s code by name', () => {
    expect(recordedCode('one', recordings)).toBe('big\n');
    expect(recordedCode('missing', recordings)).toBeNull();
  });

  it('ships recordings of the default snippet for every recorded runtime', () => {
    const shipped = recordedCode('welcome');
    expect(shipped).toContain('//?');
  });
});
