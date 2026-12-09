// shells.test.ts: the shell select lists the login shell, then each detected shell.

import { describe, expect, it } from 'vitest';
import { strings } from '../strings';
import { shellOptions } from './shells';

const zsh = { name: 'zsh', path: '/bin/zsh', default: true };
const bash = { name: 'bash', path: '/bin/bash', default: false };
const brewBash = { name: 'bash', path: '/opt/homebrew/bin/bash', default: false };

describe('shellOptions', () => {
  it('starts with the login shell, named, and tells shells of one name apart by path', () => {
    expect(shellOptions([zsh, bash, brewBash], '')).toEqual([
      ['', strings.terminal.loginShell('zsh')],
      ['/bin/zsh', 'zsh'],
      ['/bin/bash', 'bash (/bin/bash)'],
      ['/opt/homebrew/bin/bash', 'bash (/opt/homebrew/bin/bash)'],
    ]);
  });

  it('keeps a chosen shell that is no longer found, once the list is known', () => {
    expect(shellOptions(null, '/bin/fish')).toEqual([['', strings.terminal.loginShell(null)]]);
    expect(shellOptions([zsh], '/bin/fish').at(-1)).toEqual(['/bin/fish', '/bin/fish']);
  });
});
