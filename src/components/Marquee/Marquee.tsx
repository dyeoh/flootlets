/*
 * Marquee: a continuously scrolling strip of content; brand logos, promo text,
 * trust badges or any repeated items. Works horizontally or vertically, with
 * optional edge fading and hover-to-pause. The content is duplicated to create
 * a seamless loop; extra copies can be added with `repeat` for wide viewports
 * or narrow content.
 *
 * The animation pauses automatically when the user prefers reduced motion.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { createSignal, omit, onSettled, Repeat } from 'solid-js';

import { cn } from '../../lib/utils';

/**
 * Marquee's classes by orientation and variant (`fade` masks the edges). Its
 * gap comes from `--marquee-gap`, which {@link Marquee} sets from `gap`.
 */
export const marqueeVariants = cva('group relative flex gap-(--marquee-gap) overflow-hidden', {
  variants: {
    orientation: {
      horizontal: 'flex-row',
      // A vertical strip scrolls inside its own box, so it needs a height:
      // it fills a sized parent, or takes one from `class` (`h-24`).
      vertical: 'h-full flex-col',
    },
    variant: {
      default: '',
      fade: '',
    },
  },
  compoundVariants: [
    {
      orientation: 'horizontal',
      variant: 'fade',
      class: '[mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]',
    },
    {
      orientation: 'vertical',
      variant: 'fade',
      class: '[mask-image:linear-gradient(to_bottom,transparent,black_10%,black_90%,transparent)]',
    },
  ],
  defaultVariants: { orientation: 'horizontal', variant: 'default' },
});

/** Props for {@link Marquee}; anything else goes to its root `<div>`. */
export interface MarqueeProps
  extends
    Omit<JSX.HTMLAttributes<HTMLDivElement>, 'children'>,
    VariantProps<typeof marqueeVariants> {
  /** The content to scroll. Rendered `repeat` times to create a seamless loop. */
  children: JSX.Element;
  /**
   * Scroll toward the end of the axis instead of the start: right instead of
   * left when horizontal, down instead of up when vertical.
   * @defaultValue `false`
   */
  reverse?: boolean;
  /**
   * Scroll speed in pixels per second. The content is measured in the
   * browser, so the speed stays the same however long the content is.
   * @defaultValue `40`
   */
  speed?: number;
  /**
   * Pause the animation while the pointer is over the strip, so a moving
   * link can be clicked.
   * @defaultValue `false`
   */
  pauseOnHover?: boolean;
  /**
   * Space between items, and between the end of the content and its next
   * copy, as a CSS length.
   * @defaultValue `'1rem'`
   */
  gap?: string;
  /**
   * How many copies of the children fill the strip; raise it when the content
   * is narrower than the viewport. Values below 2 are treated as 2.
   * @defaultValue `2`
   */
  repeat?: number;
}

/**
 * A continuously scrolling strip. Vertical marquees need a height, from a sized
 * parent or `class` (`h-24`). The animation stops for people who prefer
 * reduced motion, and the copies are hidden from screen readers.
 *
 * @example
 * ```tsx
 * <Marquee variant="fade" pauseOnHover>
 *   <For each={brands}>{(brand) => <img src={brand.logo} alt={brand.name} />}</For>
 * </Marquee>
 * ```
 */
export function Marquee(props: MarqueeProps) {
  const rest = omit(
    props,
    'children',
    'orientation',
    'variant',
    'reverse',
    'speed',
    'pauseOnHover',
    'gap',
    'repeat',
    'class',
    'style',
  );

  const orientation = () => props.orientation ?? 'horizontal';
  const speed = () => props.speed ?? 40;
  const repeat = () => Math.max(props.repeat ?? 2, 2);

  // Distance one loop travels: a track's size plus the gap to the next copy.
  // Only known in the browser; until then the CSS falls back to 20s, so the
  // server render and the first browser render match.
  const [distance, setDistance] = createSignal<number>();
  let root!: HTMLDivElement;
  let firstTrack: HTMLDivElement | undefined;

  const measure = () => {
    if (!firstTrack) return;
    const horizontal = orientation() === 'horizontal';
    const styles = getComputedStyle(root);
    const gap = parseFloat(horizontal ? styles.columnGap : styles.rowGap) || 0;
    const size = horizontal ? firstTrack.offsetWidth : firstTrack.offsetHeight;
    setDistance(size > 0 ? size + gap : undefined);
  };

  // Browser only, once the tracks are in the page; the returned function
  // stops observing when the marquee is removed.
  onSettled(() => {
    measure();
    if (typeof ResizeObserver === 'undefined' || !firstTrack) return;
    const observer = new ResizeObserver(measure);
    observer.observe(firstTrack);
    return () => observer.disconnect();
  });

  const style = (): JSX.CSSProperties | string => {
    const vars: Record<string, string> = { '--marquee-gap': props.gap ?? '1rem' };
    const d = distance();
    if (d !== undefined && speed() > 0) vars['--marquee-duration'] = `${d / speed()}s`;
    if (typeof props.style === 'string') {
      const declarations = Object.entries(vars).map(([k, v]) => `${k}: ${v}`);
      return [...declarations, props.style].join('; ');
    }
    return { ...vars, ...props.style };
  };

  return (
    <div
      ref={root}
      data-slot="marquee"
      data-orientation={orientation()}
      data-variant={props.variant ?? 'default'}
      class={cn(
        marqueeVariants({ orientation: orientation(), variant: props.variant }),
        props.class,
      )}
      style={style()}
      {...rest}
    >
      <Repeat count={repeat()}>
        {(i) => (
          <div
            ref={(el) => {
              if (i === 0) firstTrack = el;
            }}
            data-slot="marquee-track"
            aria-hidden={i > 0 ? 'true' : undefined}
            class={cn(
              'flex shrink-0 items-center justify-around gap-(--marquee-gap)',
              orientation() === 'horizontal'
                ? 'animate-marquee-x flex-row'
                : 'animate-marquee-y flex-col',
              props.reverse && '[animation-direction:reverse]',
              props.pauseOnHover && 'group-hover:[animation-play-state:paused]',
              'motion-reduce:[animation-play-state:paused]',
            )}
          >
            {props.children}
          </div>
        )}
      </Repeat>
    </div>
  );
}
