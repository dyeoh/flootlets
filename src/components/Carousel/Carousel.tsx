/*
 * Carousel: a horizontal row of items (e.g. products) that pages left and
 * right, with previous/next buttons and page dots. Built on native CSS
 * scroll-snap, so swiping and trackpad scrolling just work.
 *
 * Ported from qilin-marketplace, keeping fixes that were only found in real
 * browsers:
 * - the page count comes from the track's real scroll width, not the item
 *   count, so a last "page" that can't scroll further never appears;
 * - paging scrolls the track by its own width, and the last page is detected
 *   by distance to the end, since the round-based ratio can come out one short;
 * - resizes resync the active page as well as the page count;
 * - scroll events from our own smooth scroll are ignored until it settles
 *   ('scrollend', with a timer fallback), which stops dots flashing on iOS.
 *
 * Added here: a labelled region announced as a carousel, slides announced as
 * "3 of 8", a keyboard-scrollable track, 24px dot targets with aria-current,
 * and instant (not smooth) scrolling for people who prefer reduced motion.
 */
import type { JSX } from '@solidjs/web';
import { createContext, createSignal, For, omit, onSettled, Show, useContext } from 'solid-js';

import { ChevronLeftIcon, ChevronRightIcon } from '../../lib/icons';
import { cn } from '../../lib/utils';
import { buttonVariants } from '../Button/Button';

interface CarouselLabels {
  previous: string;
  next: string;
  /** For example `(page) => 'Go to page ' + page`. */
  page: (page: number) => string;
  /** For example `(index, total) => index + ' of ' + total`. */
  slide: (index: number, total: number) => string;
  pages: string;
}

const DEFAULT_LABELS: CarouselLabels = {
  previous: 'Previous',
  next: 'Next',
  page: (page) => `Go to page ${page}`,
  slide: (index, total) => `${index} of ${total}`,
  pages: 'Pages',
};

interface CarouselContextValue {
  /** Hands the scrolling track to the root; returns the function that lets go of it. */
  attachContent: (el: HTMLDivElement) => () => void;
  remeasure: () => void;
  itemCount: () => number;
  pageCount: () => number;
  selectedPage: () => number;
  scrollPrev: () => void;
  scrollNext: () => void;
  scrollToPage: (page: number) => void;
  canScrollPrev: () => boolean;
  canScrollNext: () => boolean;
  labels: () => CarouselLabels;
}

// `null` rather than no default, so parts used outside <Carousel> get the
// message below instead of Solid's generic missing-context error.
const CarouselContext = createContext<CarouselContextValue | null>(null);

function useCarousel(): CarouselContextValue {
  const context = useContext(CarouselContext);
  if (!context) throw new Error('Carousel parts must be rendered inside <Carousel>');
  return context;
}

/** What the scroll maths needs to know about the track, in pixels. */
interface TrackLayout {
  width: number;
  scrollWidth: number;
  gap: number;
}

/** How long to wait after the last scroll event before treating our own smooth scroll as settled. */
const SETTLE_FALLBACK_MS = 150;

/** Props for {@link Carousel}'s root; anything else goes to its `<section>`. */
export interface CarouselProps extends JSX.HTMLAttributes<HTMLElement> {
  /** Names the carousel for screen readers, e.g. "Recommended for you". */
  label: string;
  /**
   * How many items it holds. Used for "3 of 8" slide labels and as the page
   * count before the track can be measured (first paint, server rendering).
   */
  itemCount: number;
  /** Button and announcement text, for translation. */
  labels?: Partial<CarouselLabels>;
}

function Root(props: CarouselProps) {
  const rest = omit(props, 'label', 'itemCount', 'labels', 'class', 'children');

  let container: HTMLDivElement | undefined;
  // The track's geometry as last measured, kept twice on purpose. `measured`
  // is a plain object for the scroll maths, which runs straight after a
  // measurement: a signal write can't be read back until Solid's next flush.
  // The `layout` signal re-renders what depends on it (dots, arrows).
  let measured: TrackLayout = { width: 0, scrollWidth: 0, gap: 0 };
  const [layout, setLayout] = createSignal(measured, {
    equals: (a, b) => a.width === b.width && a.scrollWidth === b.scrollWidth && a.gap === b.gap,
  });
  const [selectedPage, setSelectedPage] = createSignal(0);

  // One page of scrolling: a screenful plus the gap before the next item. Using
  // the width alone counts a phantom last page whenever the items fill whole
  // pages (2 photos, 1 per page: 2 widths + 1 gap > 2 widths).
  const strideOf = (l: TrackLayout) => l.width + l.gap;

  // Distinct scroll positions that really exist; falls back to the item count
  // until the track has layout (jsdom and server rendering never do). The
  // 1px allowance absorbs sub-pixel widths.
  const pageCountOf = (l: TrackLayout) => {
    if (l.width <= 0) return Math.max(1, props.itemCount);
    return Math.max(1, 1 + Math.ceil((l.scrollWidth - l.width - 1) / strideOf(l)));
  };
  /** Reactive page count, for rendering. */
  const pageCount = () => pageCountOf(layout());

  // The real scroll position is the source of truth. Within 1px of the end
  // counts as the last page: a short final page would round down one short.
  const updateSelectedPageFromScroll = () => {
    if (!container || container.clientWidth === 0) return;
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const pages = pageCountOf(measured);
    if (maxScrollLeft - Math.abs(container.scrollLeft) <= 1) {
      setSelectedPage(pages - 1);
      return;
    }
    const rawPage = Math.round(Math.abs(container.scrollLeft) / strideOf(measured));
    setSelectedPage(Math.min(Math.max(rawPage, 0), pages - 1));
  };

  let isProgrammaticScroll = false;
  let scrollTicking = false;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const clearSettleFallback = () => {
    clearTimeout(settleTimer);
    settleTimer = undefined;
  };

  const endProgrammaticScroll = () => {
    isProgrammaticScroll = false;
    clearSettleFallback();
    updateSelectedPageFromScroll();
  };

  // Restarted by every scroll event our own animation produces, so it only
  // has to outlast the gap between frames. Always armed alongside 'scrollend':
  // Safari exposed onscrollend before firing it, so feature detection could
  // leave the guard stuck forever.
  const armSettleFallback = () => {
    clearSettleFallback();
    settleTimer = setTimeout(endProgrammaticScroll, SETTLE_FALLBACK_MS);
  };

  // A resize changes what a page is without moving scrollLeft, so resync the
  // active page too, unless our own animation is mid-flight.
  const recomputeLayout = () => {
    if (!container) return;
    measured = {
      width: container.clientWidth,
      scrollWidth: container.scrollWidth,
      gap: parseFloat(getComputedStyle(container).columnGap) || 0,
    };
    setLayout(measured);
    if (!isProgrammaticScroll) updateSelectedPageFromScroll();
  };

  const handleScroll = () => {
    if (isProgrammaticScroll) {
      // Mid-animation positions can be non-monotonic on iOS; we already know
      // where we're going, so just extend the settle window.
      armSettleFallback();
      return;
    }
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      updateSelectedPageFromScroll();
      scrollTicking = false;
    });
  };

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Updates the active page straight away rather than waiting for the smooth
  // scroll to finish; swipes are picked up by the scroll listener instead.
  const scrollToPage = (page: number) => {
    if (!container) return;
    const clamped = Math.min(Math.max(page, 0), pageCountOf(measured) - 1);
    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const direction = getComputedStyle(container).direction === 'rtl' ? -1 : 1;
    const target = Math.min(clamped * strideOf(measured), maxScrollLeft) * direction;
    isProgrammaticScroll = true;
    armSettleFallback();
    container.scrollTo({ left: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    setSelectedPage(clamped);
  };

  const context: CarouselContextValue = {
    attachContent: (el) => {
      container = el;
      el.addEventListener('scroll', handleScroll, { passive: true });
      el.addEventListener('scrollend', endProgrammaticScroll);
      const resizeObserver = new ResizeObserver(() => recomputeLayout());
      resizeObserver.observe(el);
      recomputeLayout();
      return () => {
        el.removeEventListener('scroll', handleScroll);
        el.removeEventListener('scrollend', endProgrammaticScroll);
        resizeObserver.disconnect();
        clearSettleFallback();
        container = undefined;
      };
    },
    // Item content (late images, async data) changes scrollWidth without
    // resizing the track itself, which the ResizeObserver can't see.
    remeasure: () => queueMicrotask(recomputeLayout),
    itemCount: () => props.itemCount,
    pageCount,
    selectedPage,
    scrollPrev: () => scrollToPage(selectedPage() - 1),
    scrollNext: () => scrollToPage(selectedPage() + 1),
    scrollToPage,
    canScrollPrev: () => selectedPage() > 0,
    canScrollNext: () => selectedPage() < pageCount() - 1,
    labels: () => ({ ...DEFAULT_LABELS, ...props.labels }),
  };

  return (
    <CarouselContext value={context}>
      <section
        data-slot="carousel"
        class={cn('flex min-w-0 flex-col gap-3', props.class)}
        aria-roledescription="carousel"
        aria-label={props.label}
        {...rest}
      >
        {props.children}
      </section>
    </CarouselContext>
  );
}

function Content(props: JSX.HTMLAttributes<HTMLDivElement>) {
  const { attachContent } = useCarousel();
  const rest = omit(props, 'class');
  let track!: HTMLDivElement;
  // Listeners and the first measurement need the track in the page, so they
  // wait for the first render to settle (browser only). A ref callback runs
  // before the element is attached and cannot register a cleanup.
  onSettled(() => attachContent(track));
  // Focusable so keyboard users can scroll it with the arrow keys. --per-page
  // is how many items fit on a screen; --gap the space between them.
  return (
    <div
      ref={track}
      data-slot="carousel-content"
      class={cn(
        'flex snap-x snap-mandatory [scrollbar-width:none] gap-(--gap) overflow-x-auto overscroll-x-contain [--gap:calc(var(--spacing)*3)] [--per-page:1] sm:[--per-page:2] min-[56rem]:[--per-page:3] min-[72rem]:[--per-page:4] [&::-webkit-scrollbar]:hidden',
        props.class,
      )}
      // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- a scrolling region must take focus, or keyboard users can't scroll it (axe: scrollable-region-focusable)
      tabindex="0"
      {...rest}
    />
  );
}

/** Props for `Carousel.Item`, one slide; anything else goes to its `<div>`. */
export interface CarouselItemProps extends JSX.HTMLAttributes<HTMLDivElement> {
  /** Position in the list, from `<For>`'s index; used for the "3 of 8" label. */
  index: number;
}

function Item(props: CarouselItemProps) {
  const { remeasure, itemCount, labels } = useCarousel();
  const rest = omit(props, 'index', 'class');
  // Adding an item grows scrollWidth and removing one shrinks it, neither of
  // which resizes the track, so remeasure when this item arrives and leaves.
  onSettled(() => {
    remeasure();
    return remeasure;
  });
  return (
    <div
      data-slot="carousel-item"
      // N items plus N-1 gaps fill the track exactly, so pages end on whole
      // items (see the qilin notes).
      class={cn(
        'min-w-0 shrink-0 grow-0 basis-[calc((100%_-_(var(--per-page)_-_1)_*_var(--gap))_/_var(--per-page))] snap-start',
        props.class,
      )}
      role="group"
      aria-roledescription="slide"
      aria-label={labels().slide(props.index + 1, itemCount())}
      {...rest}
    />
  );
}

// Round outline buttons; disabled stays visibly present (border, mild fade).
// Chevrons point the way the page moves, mirrored for right-to-left pages.
const arrowClass = cn(
  buttonVariants({ variant: 'outline', size: 'icon' }),
  'rounded-full [&_svg]:rtl:-scale-x-100',
);

function Previous(props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { scrollPrev, canScrollPrev, labels } = useCarousel();
  const rest = omit(props, 'class');
  return (
    <button
      type="button"
      data-slot="carousel-previous"
      class={cn(arrowClass, props.class)}
      aria-label={labels().previous}
      disabled={!canScrollPrev()}
      onClick={() => scrollPrev()}
      {...rest}
    >
      <ChevronLeftIcon />
    </button>
  );
}

function Next(props: JSX.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { scrollNext, canScrollNext, labels } = useCarousel();
  const rest = omit(props, 'class');
  return (
    <button
      type="button"
      data-slot="carousel-next"
      class={cn(arrowClass, props.class)}
      aria-label={labels().next}
      disabled={!canScrollNext()}
      onClick={() => scrollNext()}
      {...rest}
    >
      <ChevronRightIcon />
    </button>
  );
}

function Dots(props: JSX.HTMLAttributes<HTMLDivElement>) {
  const { pageCount, selectedPage, scrollToPage, labels } = useCarousel();
  const rest = omit(props, 'class');
  return (
    <Show when={pageCount() > 1}>
      <div
        data-slot="carousel-dots"
        class={cn('flex justify-center', props.class)}
        role="group"
        aria-label={labels().pages}
        {...rest}
      >
        <For each={Array.from({ length: pageCount() }, (_, i) => i)}>
          {(page) => (
            <button
              type="button"
              // A 24px target around an 8px dot; the current page's dot is a wider pill.
              class="grid size-6 place-items-center before:size-2 before:rounded-full before:bg-input before:transition-[width,background-color] aria-[current=true]:before:w-5 aria-[current=true]:before:bg-primary motion-reduce:before:transition-none"
              aria-label={labels().page(page + 1)}
              aria-current={selectedPage() === page ? 'true' : undefined}
              onClick={() => scrollToPage(page)}
            />
          )}
        </For>
      </div>
    </Show>
  );
}

/**
 * A row of items that pages left and right, by swipe, trackpad, keyboard or
 * its buttons. Compose the parts you want: `Content` is the scrolling track,
 * each `Item` a slide, and `Previous`, `Next` and `Dots` the controls.
 *
 * @example
 * ```tsx
 * <Carousel label="Recommended for you" itemCount={products.length}>
 *   <Carousel.Content>
 *     <For each={products}>
 *       {(product, i) => (
 *         <Carousel.Item index={i()}>
 *           <ProductCard>…</ProductCard>
 *         </Carousel.Item>
 *       )}
 *     </For>
 *   </Carousel.Content>
 *   <Carousel.Previous />
 *   <Carousel.Next />
 *   <Carousel.Dots />
 * </Carousel>
 * ```
 */
export const Carousel = Object.assign(Root, { Content, Item, Previous, Next, Dots });
