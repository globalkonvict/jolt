// settings.test.ts: the code font settings reach the root, safely.

import { describe, expect, it } from 'vitest';
import { defaults } from '../settings/registry';
import { applyCodeFont } from './settings';

describe('applyCodeFont', () => {
  it('sets size and a line height that never drops below 24px', () => {
    const root = document.createElement('div');
    applyCodeFont({ ...defaults(), 'editor.fontSize': 14 }, root);
    expect(root.style.getPropertyValue('--code-size')).toBe('14px');
    expect(root.style.getPropertyValue('--code-line')).toBe('24px');
    applyCodeFont({ ...defaults(), 'editor.fontSize': 10 }, root);
    expect(root.style.getPropertyValue('--code-line')).toBe('24px');
    applyCodeFont({ ...defaults(), 'editor.fontSize': 21 }, root);
    expect(root.style.getPropertyValue('--code-line')).toBe('36px');
  });

  it('turns ligatures on and off', () => {
    const root = document.createElement('div');
    applyCodeFont(defaults(), root);
    expect(root.style.getPropertyValue('--code-ligatures')).toBe('normal');
    applyCodeFont({ ...defaults(), 'editor.ligatures': false }, root);
    expect(root.style.getPropertyValue('--code-ligatures')).toBe('none');
  });

  it('quotes a chosen font and strips characters that could end the value', () => {
    const root = document.createElement('div');
    applyCodeFont({ ...defaults(), 'editor.fontFamily': 'Fira Code"; color: red' }, root);
    expect(root.style.getPropertyValue('--font-code')).toBe(
      '"Fira Code color: red", "Symbols Nerd Font Mono", ui-monospace, monospace',
    );
    applyCodeFont(defaults(), root);
    expect(root.style.getPropertyValue('--font-code')).toBe('');
  });
});
