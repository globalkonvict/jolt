// setup.ts: test environment fixes for jsdom, loaded before every unit test.
//
// Why it exists: jsdom lacks a few browser APIs CodeMirror and the theme use.
// Talks to: Vitest (setupFiles in vite.config.ts).

import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(cleanup);

// jsdom has no Tauri; the fake backend says it is the desktop app, which builds the native menu.
vi.mock('../commands/menu', () => ({ buildMenu: async () => {} }));

// jsdom has no layout, so CodeMirror's measuring calls need stand-ins.
if (!document.createRange().getClientRects) {
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
}
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }) as unknown as MediaQueryList;
}
// No layout means nothing to scroll; the tab strip scrolls the shown tab into view.
Element.prototype.scrollIntoView ??= () => {};
// jsdom's <dialog> has no modal mode; sheets open with showModal.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
// jsdom has no ResizeObserver; with no layout there is nothing to observe (the tab strip uses one).
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
