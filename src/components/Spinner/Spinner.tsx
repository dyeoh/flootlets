/*
 * Spinner: shows that something is loading. Announced to screen readers as a
 * status unless `decorative` (e.g. inside a button that already says so).
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';

/** Spinner's classes by size. */
export const spinnerVariants = cva('inline-flex shrink-0 align-middle', {
  variants: {
    size: { sm: 'size-4', default: 'size-5', lg: 'size-8' },
  },
  defaultVariants: { size: 'default' },
});

/** Props for {@link Spinner}; anything else goes to its `<span>`. */
export interface SpinnerProps
  extends JSX.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof spinnerVariants> {
  /**
   * Text announced to screen readers, such as "Loading products".
   * @defaultValue `'Loading'`
   */
  label?: string;
  /** Hide it from assistive technology when something else already announces the state. */
  decorative?: boolean;
}

/**
 * Shows that something is loading, announced as a status. Make it
 * `decorative` where something else already says so, as `Button`'s
 * `loading` does.
 *
 * @example
 * ```tsx
 * <Spinner label="Loading products" />
 * ```
 */
export function Spinner(props: SpinnerProps) {
  const rest = omit(props, 'label', 'size', 'decorative', 'class');
  return (
    <span
      data-slot="spinner"
      class={cn(spinnerVariants({ size: props.size }), props.class)}
      role={props.decorative ? undefined : 'status'}
      aria-hidden={props.decorative ? 'true' : undefined}
      {...rest}
    >
      {/* A slow pulse instead of spinning for people who prefer reduced motion. */}
      <span class="size-full animate-spin rounded-full border-2 border-current border-e-transparent motion-reduce:animate-pulse motion-reduce:border-e-current" />
      <Show when={!props.decorative}>
        <span class="sr-only">{props.label ?? 'Loading'}</span>
      </Show>
    </span>
  );
}
