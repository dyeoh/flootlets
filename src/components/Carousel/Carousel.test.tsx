import { fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { flush, For } from 'solid-js';
import { afterEach, describe, expect, test, vi } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { Carousel } from './Carousel';

/**
 * Simulates real layout, which jsdom lacks: the track's visible and scrollable
 * widths, its scroll position, and a ResizeObserver we can fire on demand.
 */
function simulateLayout() {
  let resize = () => {};
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const geometry = { clientWidth: 0, scrollWidth: 0, scrollLeft: 0 };
  const attach = (track: HTMLElement) => {
    for (const key of ['clientWidth', 'scrollWidth', 'scrollLeft'] as const) {
      Object.defineProperty(track, key, {
        configurable: true,
        get: () => geometry[key],
        set: (v: number) => (geometry[key] = v),
      });
    }
    track.scrollTo = ((opts: ScrollToOptions) => {
      geometry.scrollLeft = opts.left ?? 0;
    }) as HTMLElement['scrollTo'];
  };
  return {
    geometry,
    attach,
    // A real observer callback is followed by Solid's own flush before the
    // next paint; here the test asserts straight after, so flush by hand.
    resize: () => {
      resize();
      flush();
    },
  };
}

describe('Carousel', () => {
  const items = ['Kuih Lapis', 'Tudung', 'Baju Kurung', 'Kerepek', 'Dodol'];
  const carousel = () => (
    <Carousel label="Recommended for you" itemCount={items.length}>
      <Carousel.Content>
        <For each={items}>{(name, i) => <Carousel.Item index={i()}>{name}</Carousel.Item>}</For>
      </Carousel.Content>
      <Carousel.Previous />
      <Carousel.Next />
      <Carousel.Dots />
    </Carousel>
  );
  const dots = () => screen.getAllByRole('button', { name: /Go to page/ });
  const currentDot = () => dots().findIndex((d) => d.getAttribute('aria-current') === 'true') + 1;
  const track = () => document.querySelector('[data-slot=carousel-content]') as HTMLElement;

  afterEach(() => vi.unstubAllGlobals());

  test('a labelled carousel of numbered slides, with a keyboard-scrollable track', () => {
    render(carousel);
    const region = screen.getByRole('region', { name: 'Recommended for you' });
    expect(region).toHaveAttribute('aria-roledescription', 'carousel');
    expect(screen.getByRole('group', { name: '3 of 5' })).toHaveTextContent('Baju Kurung');
    expect(track()).toHaveAttribute('tabindex', '0');
  });

  test('before layout there is one page per item; buttons follow the current page', async () => {
    render(carousel);
    const prev = screen.getByRole('button', { name: 'Previous' });
    expect(prev).toBeDisabled();
    expect(dots()).toHaveLength(5);
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(prev).toBeEnabled();
    expect(currentDot()).toBe(2);
  });

  test('page count comes from the real scroll width, not the item count', () => {
    const layout = simulateLayout();
    render(carousel);
    layout.attach(track());
    // 5 items, 2 per 624px screen: only 3 distinct scroll positions exist.
    Object.assign(layout.geometry, { clientWidth: 624, scrollWidth: 624 * 2 + 212 });
    layout.resize();
    expect(dots()).toHaveLength(3);
  });

  test('the gap between items is part of a page: no phantom last page', async () => {
    const layout = simulateLayout();
    render(carousel);
    track().style.columnGap = '12px';
    layout.attach(track());
    // 5 items, 1 per 400px screen, 12px apart: 5 pages, though 2048 / 400 > 5.
    Object.assign(layout.geometry, { clientWidth: 400, scrollWidth: 5 * 400 + 4 * 12 });
    layout.resize();
    expect(dots()).toHaveLength(5);
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(layout.geometry.scrollLeft).toBe(412);
    layout.geometry.scrollLeft = 3 * 412;
    track().dispatchEvent(new Event('scroll'));
    await waitFor(() => expect(currentDot()).toBe(4));
  });

  test('swiping to the very end selects the last page, even when it is short', async () => {
    const layout = simulateLayout();
    render(carousel);
    layout.attach(track());
    // A last page only 250px wide: 250/976 rounds down to page 1 without the end check.
    Object.assign(layout.geometry, { clientWidth: 976, scrollWidth: 976 + 250 });
    layout.resize();
    expect(dots()).toHaveLength(2);
    layout.geometry.scrollLeft = 250;
    track().dispatchEvent(new Event('scroll'));
    await waitFor(() => expect(currentDot()).toBe(2));
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  test('a resize resyncs the current page, not just the page count', async () => {
    const layout = simulateLayout();
    render(carousel);
    layout.attach(track());
    Object.assign(layout.geometry, { clientWidth: 976, scrollWidth: 976 + 250, scrollLeft: 250 });
    layout.resize();
    expect(currentDot()).toBe(2);
    // The window narrows: same scroll position, but pages are now 400px wide.
    Object.assign(layout.geometry, { clientWidth: 400 });
    layout.resize();
    expect(dots()).toHaveLength(4);
    expect(currentDot()).toBe(2); // 250 / 400 rounds to the 2nd page
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  test('scroll events from our own smooth scroll do not move the dots (iOS flicker)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame'] });
    try {
      const layout = simulateLayout();
      render(carousel);
      layout.attach(track());
      Object.assign(layout.geometry, { clientWidth: 400, scrollWidth: 1200 });
      layout.resize();
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      expect(currentDot()).toBe(2);
      // Mid-animation, WebKit can report a position that rounds to the old page.
      layout.geometry.scrollLeft = 120;
      track().dispatchEvent(new Event('scroll'));
      vi.advanceTimersByTime(16);
      expect(currentDot()).toBe(2);
      // Once settled, the real position is the source of truth again.
      layout.geometry.scrollLeft = 400;
      vi.advanceTimersByTime(200);
      expect(currentDot()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test('has no accessibility violations', async () => {
    const { container } = render(carousel);
    await expectNoAxeViolations(container);
  });
});
