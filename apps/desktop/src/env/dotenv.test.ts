// dotenv.test.ts: the `.env` rules that every dotenv tool agrees on.

import { describe, expect, it } from 'vitest';
import { formatDotenv, mergeEnv, parseDotenv } from './dotenv';

describe('parseDotenv', () => {
  it('reads names, comments, export and both kinds of quotes', () => {
    const text = [
      '# a comment',
      '',
      'PLAIN=hello world # trailing comment',
      'export TOKEN = abc',
      "SINGLE='keep \\n as is'",
      'DOUBLE="line one\\nsays \\"hi\\""',
      'EMPTY=',
      'HASH=a#b',
      'WIN="x" # see C:\\temp',
    ].join('\n');
    expect(parseDotenv(text)).toEqual({
      vars: [
        ['PLAIN', 'hello world'],
        ['TOKEN', 'abc'],
        ['SINGLE', 'keep \\n as is'],
        ['DOUBLE', 'line one\nsays "hi"'],
        ['EMPTY', ''],
        ['HASH', 'a#b'],
        ['WIN', 'x'],
      ],
      badLines: [],
    });
  });

  it('reports lines it cannot read, and the last repeat wins', () => {
    const parsed = parseDotenv('A=1\nnot a variable\n1BAD=2\nB="open\nA=3\r\n');
    expect(parsed.vars).toEqual([['A', '3']]);
    expect(parsed.badLines).toEqual([2, 3, 4]);
  });
});

describe('formatDotenv', () => {
  it('quotes only values that need it, and parses back to the same values', () => {
    const vars: [string, string][] = [
      ['A', 'plain'],
      ['B', 'two words'],
      ['C', 'quote " and \\ and\nnewline'],
      ['D', ''],
    ];
    const text = formatDotenv(vars);
    expect(text.split('\n')[0]).toBe('A=plain');
    expect(parseDotenv(text).vars).toEqual(vars);
  });
});

describe('mergeEnv', () => {
  it('lets later layers win', () => {
    expect(
      mergeEnv(
        [
          ['A', '1'],
          ['B', '1'],
        ],
        [['A', '2']],
      ),
    ).toEqual([
      ['A', '2'],
      ['B', '1'],
    ]);
  });
});
