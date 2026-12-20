/*
 * Skeleton: a placeholder shape while content loads. Hidden from screen
 * readers; mark the loading region with aria-busy instead.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit } from 'solid-js';

import { cn } from '../../lib/utils';

/** Skeleton's classes by shape: a block, a line of text, or a circle (an avatar). */
export const skeletonVariants = cva(
  'block w-full animate-pulse bg-accent motion-reduce:animate-none',
  {
    variants: {
      shape: {
        rect: 'h-4 rounded-md',
        text: 'my-[0.35em] h-[0.8em] rounded-sm',
        circle: 'aspect-square rounded-full',
      },
    },
    defaultVariants: { shape: 'rect' },
  },
);

/** Props for {@link Skeleton}; anything else goes to its `<span>`. */
export interface SkeletonProps
  extends JSX.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof skeletonVariants> {
  /**
   * Width, as any CSS length.
   * @defaultValue the full width
   */
  width?: string;
  /**
   * Height, as any CSS length.
   * @defaultValue the shape's own: one line for `rect` and `text`
   */
  height?: string;
}

/**
 * A placeholder shape while content loads. It is hidden from screen readers,
 * so mark the region that is loading with `aria-busy="true"` instead.
 *
 * @example
 * ```tsx
 * <div aria-busy="true">
 *   <Skeleton shape="circle" width="3rem" />
 *   <Skeleton shape="text" width="60%" />
 * </div>
 * ```
 */
export function Skeleton(props: SkeletonProps) {
  const rest = omit(props, 'width', 'height', 'shape', 'class', 'style');
  return (
    <span
      data-slot="skeleton"
      class={cn(skeletonVariants({ shape: props.shape }), props.class)}
      aria-hidden="true"
      style={{
        'inline-size': props.width,
        'block-size': props.height,
        ...(typeof props.style === 'object' ? props.style : {}),
      }}
      {...rest}
    />
  );
}
