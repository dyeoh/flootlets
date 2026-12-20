/*
 * VisuallyHidden: text for screen readers only, e.g. "Original price" before
 * a struck-through price, or a label for an icon-only button.
 */
import type { JSX } from '@solidjs/web';
import { omit } from 'solid-js';

import { cn } from '../../lib/utils';

export type VisuallyHiddenProps = JSX.HTMLAttributes<HTMLSpanElement>;

/** Renders its children for assistive technology without showing them. */
export function VisuallyHidden(props: VisuallyHiddenProps) {
  const rest = omit(props, 'class');
  return <span data-slot="visually-hidden" class={cn('sr-only', props.class)} {...rest} />;
}
