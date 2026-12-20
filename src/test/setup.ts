// Shared setup for the `dom` test project.
import { afterEach } from 'vitest';
import { cleanup, configure } from '@solidjs/testing-library';
import '@testing-library/jest-dom/vitest';
import { flush } from 'solid-js';

afterEach(() => cleanup());

// Solid 2 applies signal writes in a batch on the next microtask, so right
// after `fireEvent.click(...)` the DOM would still show the old state. Flush
// once each fired event has been handled, so a test can assert straight away
// (React Testing Library does the same with `act`). Tests that write a signal
// themselves still call `flush()` or wait.
configure({
  eventWrapper: (fire) => {
    const result = fire();
    flush();
    return result;
  },
});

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

// jsdom's window.scrollTo only logs "Not implemented"; Kobalte 2 calls it
// when a dialog closes, to put the page back where it was.
window.scrollTo = () => {};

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
