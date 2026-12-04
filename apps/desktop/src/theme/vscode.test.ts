// vscode.test.ts: VS Code theme files are read and converted to Jolt tokens.

import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { convertVscodeTheme, isVscodeTheme, parseTolerantJson } from './vscode';

const convert = (data: Record<string, unknown>, file?: string) => {
  const out = convertVscodeTheme(data, file);
  if (typeof out === 'string') throw new Error(out);
  return out;
};

const sample = {
  name: 'Test Blue',
  type: 'dark',
  colors: {
    'editor.background': '#102030ff',
    'editor.foreground': '#ddeeff',
    'panel.background': '#112233',
    focusBorder: '#44aaff',
    'titleBar.activeBackground': '#223344',
    'titleBar.activeForeground': '#ffffff',
    'editorError.foreground': 7,
  },
  tokenColors: [
    { scope: ['keyword', 'storage'], settings: { foreground: '#ff0001' } },
    { scope: 'string.quoted.double, comment', settings: { foreground: '#00ff02' } },
    { scope: 'source.js string', settings: { foreground: '#123456' } },
    { scope: 'constant.numeric', settings: { fontStyle: 'bold' } },
  ],
};

describe('parseTolerantJson', () => {
  it('drops comments and trailing commas', () => {
    expect(parseTolerantJson('{ // a\n "a": [1, 2, /* b */ ], "b": 1, }')).toEqual({
      a: [1, 2],
      b: 1,
    });
  });
  it('keeps the same characters inside strings', () => {
    const text = '{"a": "// x /* y */ , ]", "b": "q\\" // z", }';
    expect(parseTolerantJson(text)).toEqual({ a: '// x /* y */ , ]', b: 'q" // z' });
  });
  it('leaves plain JSON alone and still rejects bad JSON', () => {
    expect(parseTolerantJson('{"a":[1,{"b":null}]}')).toEqual({ a: [1, { b: null }] });
    expect(() => parseTolerantJson('{')).toThrow();
  });
});

describe('convertVscodeTheme', () => {
  it('maps colours and scopes', () => {
    const out = convert(sample);
    expect(out.colors).toEqual({
      ground: '#102030ff',
      panel: '#112233',
      ink: '#ddeeff',
      'rule-strong': '#44aaff',
      accent: '#44aaff',
      strip: '#223344',
      'strip-ink': '#ffffff',
    });
    expect(out.syntax).toEqual({ keyword: '#ff0001', string: '#00ff02', comment: '#00ff02' });
  });

  it('uses a prefix match only when nothing matches exactly', () => {
    const rules = (scope: string, scope2 = 'keyword') => ({
      tokenColors: [
        { scope, settings: { foreground: '#111111' } },
        { scope: scope2, settings: { foreground: '#222222' } },
      ],
    });
    expect(convert({ name: 'a', ...rules('keyword.control.flow', 'other') }).syntax.keyword).toBe(
      '#111111',
    );
    expect(convert({ name: 'a', ...rules('keyword.control.flow') }).syntax.keyword).toBe('#222222');
  });

  it('ignores descendant selectors', () => {
    const out = convert({
      name: 'a',
      tokenColors: [{ scope: 'a string', settings: { foreground: '#111111' } }],
    });
    expect(out.syntax).toEqual({});
  });

  it('reads an older theme with global settings', () => {
    const out = convert({
      name: 'old',
      tokenColors: [
        { settings: { background: '#ffffff', foreground: '#000000', selection: '#cccccc' } },
      ],
    });
    expect(out.colors).toEqual({ ground: '#ffffff', ink: '#000000', selection: '#cccccc' });
    expect(out.kind).toBe('light');
  });

  it('refuses what it cannot follow', () => {
    expect(convertVscodeTheme({ include: './x.json' })).toBe(strings.themes.vscodeInclude);
    expect(convertVscodeTheme({ colors: [] })).toBe(strings.themes.vscodeBadColours);
    expect(convertVscodeTheme({ tokenColors: './x.json' })).toBe(strings.themes.vscodeBadColours);
  });

  it('takes the kind from type, else from the ground', () => {
    expect(convert({ name: 'a', type: 'hcLight' }).kind).toBe('light');
    expect(convert({ name: 'a', type: 'hc' }).kind).toBe('dark');
    const ground = (c: string) => ({ name: 'a', colors: { 'editor.background': c } });
    expect(convert(ground('#fff')).kind).toBe('light');
    expect(convert(ground('#ffffff80')).kind).toBe('light');
    expect(convert(ground('#222')).kind).toBe('dark');
    expect(convert(ground('red')).kind).toBe('dark');
    expect(convert({ name: 'a' }).kind).toBe('dark');
  });

  it('falls back to the file name for the name', () => {
    expect(convert({ type: 'dark' }, 'night.json').name).toBe('night');
    expect(convertVscodeTheme({ type: 'dark' })).toBe(strings.themes.noName);
    expect(convert({ name: ' ', type: 'dark' }, 'x.json').name).toBe('x');
  });

  it('keeps strip text with its ground', () => {
    const base = { 'editor.foreground': '#eeeeee', descriptionForeground: '#999999' };
    const withStrip = convert({
      name: 'a',
      colors: { ...base, 'titleBar.activeBackground': '#333333' },
    });
    expect(withStrip.colors['strip-ink']).toBe('#eeeeee');
    expect(withStrip.colors['strip-ink-muted']).toBe('#999999');
    const noStrip = convert({
      name: 'a',
      colors: { ...base, 'titleBar.activeForeground': '#ffffff', 'tab.hoverBackground': '#444444' },
    });
    for (const t of ['strip', 'strip-ink', 'strip-ink-muted', 'strip-hover']) {
      expect(noStrip.colors[t]).toBeUndefined();
    }
  });
});

describe('isVscodeTheme', () => {
  it('recognises VS Code files and leaves Jolt files alone', () => {
    expect(isVscodeTheme({ colors: { 'editor.background': '#000' } })).toBe(true);
    expect(isVscodeTheme({ tokenColors: [] })).toBe(true);
    expect(isVscodeTheme({ name: 'x', kind: 'dark', colors: { ground: '#000' } })).toBe(false);
    expect(isVscodeTheme({ type: 'dark', syntax: {} })).toBe(false);
  });
});
