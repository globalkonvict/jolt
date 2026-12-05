// tokens.test.ts: the website's token CSS carries every app token, for both themes.

import { describe, expect, it } from 'vitest';
import dark from '../../../desktop/src/theme/dark.json';
import light from '../../../desktop/src/theme/light.json';
import { declarations, tokensCss } from './tokens';

describe('tokens', () => {
  it('writes every colour and syntax token with the app names', () => {
    const css = declarations(dark);
    expect(css).toContain(`--color-ground:${dark.colors.ground};`);
    expect(css).toContain(`--syntax-keyword:${dark.syntax.keyword};`);
    expect(css).toContain('color-scheme:dark;');
    expect(css.match(/--/g)).toHaveLength(
      Object.keys(dark.colors).length + Object.keys(dark.syntax).length,
    );
  });

  it('follows the system with no script on the landing page', () => {
    const css = tokensCss('system');
    expect(css).toContain(`@media (prefers-color-scheme: light){:root{${declarations(light)}}}`);
    expect(css).not.toContain('data-theme');
  });

  it("follows Starlight's switch, and the system when scripts are off", () => {
    const css = tokensCss('starlight');
    expect(css).toContain(`:root[data-theme='light']{${declarations(light)}}`);
    expect(css).toContain(':root:not([data-theme])');
  });
});
