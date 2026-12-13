// Shared setup for the `dom` test project.
import { afterEach } from 'vitest';
import { cleanup } from '@solidjs/testing-library';
import '@testing-library/jest-dom/vitest';

afterEach(() => cleanup());

// jsdom has no matchMedia (used for prefers-color-scheme / reduced motion).
// Always "no match"; tests needing a specific answer stub it themselves.
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

// jsdom has no ResizeObserver or real layout (everything is 0 wide); the
// stub only needs to exist for components that measure themselves.
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// jsdom has no pointer capture; Kobalte's swipe and press handling call it.
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}

// jsdom has no Element.scrollTo (every real browser does).
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = function (this: Element, options?: ScrollToOptions | number) {
    if (typeof options === 'object' && options.left !== undefined) this.scrollLeft = options.left;
  } as Element['scrollTo'];
}

// jsdom has no canvas: getContext logs "not implemented" and returns nothing.
// Return null quietly, as a browser without canvas support would; tests that
// need a context stub their own.
HTMLCanvasElement.prototype.getContext = (() => null) as HTMLCanvasElement['getContext'];
