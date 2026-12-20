/*
 * Link: an inline text link in the primary colour. `external` opens in a new
 * tab safely and tells screen-reader users it will.
 */
import type { JSX } from '@solidjs/web';
import { omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';

export interface LinkProps extends JSX.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  /** Open in a new tab, with rel="noopener noreferrer" and an announced hint. */
  external?: boolean;
}

export function Link(props: LinkProps) {
  const rest = omit(props, 'external', 'class', 'children');
  return (
    <a
      data-slot="link"
      class={cn(
        'text-primary underline decoration-1 underline-offset-[0.18em] hover:decoration-2',
        props.class,
      )}
      target={props.external ? '_blank' : undefined}
      rel={props.external ? 'noopener noreferrer' : undefined}
      {...rest}
    >
      {props.children}
      <Show when={props.external}>
        {/* The space is its own text node: names computed from text trim each element. */}{' '}
        <span class="sr-only">(opens in a new tab)</span>
      </Show>
    </a>
  );
}
