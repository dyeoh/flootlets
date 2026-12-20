/*
 * Link: an inline text link in the primary colour. `external` opens in a new
 * tab safely and tells screen-reader users it will.
 */
import type { JSX } from '@solidjs/web';
import { omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';

/** Props for {@link Link}; anything else goes to its `<a>`. */
export interface LinkProps extends JSX.AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Where it goes. Required: a link without one is not a link to anyone. */
  href: string;
  /** Open in a new tab, with rel="noopener noreferrer" and an announced hint. */
  external?: boolean;
}

/**
 * An inline text link in the primary colour, underlined so it doesn't rely
 * on colour alone. For a link that looks like a button, use
 * `Button` with `href`.
 *
 * @example
 * ```tsx
 * <Link href="https://example.com/returns" external>Returns policy</Link>
 * ```
 */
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
