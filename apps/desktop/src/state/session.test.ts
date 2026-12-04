// session.test.ts: session.json comes back after a restart, and broken parts are dropped.

import { describe, expect, it } from 'vitest';
import { freeName, newTab, parseSession, serializeSession } from './session';

describe('session.json', () => {
  it('round-trips the tabs and the active one', () => {
    const session = {
      tabs: [
        { ...newTab('a', 'one.ts', '1'), runtimeId: 'node', logpoints: [2], folder: '/p' },
        {
          ...newTab('b', 'two.js', '2'),
          env: [['A', '1']] as [string, string][],
          envFile: '/p/.env',
        },
      ],
      activeId: 'b',
    };
    expect(parseSession(serializeSession(session))).toEqual(session);
  });

  it('drops broken tabs and duplicates, and fixes a missing active tab', () => {
    const text = JSON.stringify({
      activeId: 'gone',
      tabs: [
        { id: 'a', filename: 'a.ts', code: 'x', logpoints: [1, 'two'], env: [['A'], ['B', 'b']] },
        { id: 'a', filename: 'again.ts', code: '' },
        { id: 'c', filename: 'notes.txt', code: '' },
        { id: 'd', code: 'no name' },
        null,
      ],
    });
    expect(parseSession(text)).toEqual({
      tabs: [{ ...newTab('a', 'a.ts', 'x'), logpoints: [1], env: [['B', 'b']] }],
      activeId: 'a',
    });
  });

  it('starts fresh when there is nothing usable', () => {
    for (const text of [null, 'not json', '{}', '{"tabs":[]}', '[]']) {
      expect(parseSession(text)).toBeNull();
    }
  });

  it('names new tabs scratch.ts, scratch-2.ts, …', () => {
    expect(freeName([])).toBe('scratch.ts');
    expect(freeName(['scratch.ts', 'scratch-2.ts'])).toBe('scratch-3.ts');
    expect(freeName(['scratch.ts'], 'snippet', 'js')).toBe('snippet.js');
  });
});
