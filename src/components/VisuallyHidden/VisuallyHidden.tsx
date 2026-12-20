/*
 * VisuallyHidden: text for screen readers only, e.g. "Original price" before
 * a struck-through price, or a label for an icon-only button.
 */
import type { JSX } from '@solidjs/web';
import { omit } from 'solid-js';

import { cn } from '../../lib/utils';

/** Props for {@link VisuallyHidden}: anything a `<span>` takes. */
export type VisuallyHiddenProps = JSX.HTMLAttributes<HTMLSpanElement>;

/**
 * Renders its children for assistive technology without showing them, such
 * as the name of an icon-only button.
 *
 * @example
 * ```tsx
 * <button type="button">
 *   <svg aria-hidden="true">…</svg>
 *   <VisuallyHidden>Close</VisuallyHidden>
 * </button>
 * ```
 */
export function VisuallyHidden(props: VisuallyHiddenProps) {
  const rest = omit(props, 'class');
  return <span data-slot="visually-hidden" class={cn('sr-only', props.class)} {...rest} />;
}
