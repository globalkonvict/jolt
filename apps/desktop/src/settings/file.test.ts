// file.test.ts: settings.json survives anything a person may type into it.

import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { parseSettings, serializeSettings } from './file';
import { defaults, SETTING_IDS, SETTINGS } from './registry';

describe('settings.json', () => {
  it('gives the defaults when the file is missing, not JSON, or not an object', () => {
    for (const text of [null, '{oops', '[1]', '"x"']) {
      const loaded = parseSettings(text);
      expect(loaded.settings).toEqual(defaults());
      expect(loaded.unreadable).toBe(text !== null);
    }
  });

  it('keeps valid values, falls back on invalid ones, and keeps unknown keys', () => {
    const loaded = parseSettings(
      JSON.stringify({
        'editor.fontSize': 18,
        'editor.tabWidth': 99,
        'run.mode': 'sometimes',
        'editor.wordWrap': 'yes',
        'future.thing': [1, 2],
      }),
    );
    expect(loaded.settings['editor.fontSize']).toBe(18);
    expect(loaded.settings['editor.tabWidth']).toBe(2);
    expect(loaded.settings['run.mode']).toBe('live');
    expect(loaded.invalid).toEqual(['editor.tabWidth', 'run.mode', 'editor.wordWrap']);
    expect(loaded.extra).toEqual({ 'future.thing': [1, 2] });
  });

  it('keeps unknown keys that share a name with an object method', () => {
    const loaded = parseSettings('{"toString": 1, "constructor": "x"}');
    expect(loaded.invalid).toEqual([]);
    expect(loaded.extra).toEqual({ toString: 1, constructor: 'x' });
  });

  it('writes only changed values, then unknown keys, and reads them back', () => {
    const settings = { ...defaults(), 'run.mode': 'manual', 'editor.fontSize': 16 };
    const text = serializeSettings(settings, { 'future.thing': true });
    expect(text).toBe(
      '{\n  "editor.fontSize": 16,\n  "run.mode": "manual",\n  "future.thing": true\n}\n',
    );
    expect(parseSettings(text).settings).toEqual(settings);
    expect(serializeSettings(defaults())).toBe('{}\n');
  });

  it('every default is valid and every setting has a label', () => {
    for (const id of SETTING_IDS) {
      expect(parseSettings(JSON.stringify({ [id]: SETTINGS[id].default })).invalid).toEqual([]);
      expect(strings.settings.items[id].label).not.toBe('');
    }
  });
});
