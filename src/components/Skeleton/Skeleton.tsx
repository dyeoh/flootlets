/*
 * Skeleton: a placeholder shape while content loads. Hidden from screen
 * readers; mark the loading region with aria-busy instead.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit } from 'solid-js';

import { cn } from '../../lib/utils';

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

export interface SkeletonProps
  extends JSX.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof skeletonVariants> {
  /** Any CSS length. Defaults to the full width. */
  width?: string;
  /** Any CSS length. Defaults to one line of text. */
  height?: string;
}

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
