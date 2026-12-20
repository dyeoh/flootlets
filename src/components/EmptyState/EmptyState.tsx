/*
 * EmptyState: what to show when there's nothing to show yet, like an empty
 * cart or a search with no results, with a way forward.
 */
import { dynamic, type JSX } from '@solidjs/web';
import { omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';

/** Props for {@link EmptyState}; anything else goes to its `<div>`. */
export interface EmptyStateProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** What is empty, as a heading: "Your cart is empty". */
  title: JSX.Element;
  /** What to do about it: "Browse the shop and add something you like." */
  description?: JSX.Element;
  /** Decorative illustration or icon; hidden from screen readers. */
  icon?: JSX.Element;
  /** A way forward, e.g. a "Continue shopping" button. */
  action?: JSX.Element;
  /**
   * Heading level for the title, to fit the page outline.
   * @defaultValue `2`
   */
  headingLevel?: 2 | 3 | 4;
}

/**
 * What to show when there's nothing to show yet, such as an empty cart or a
 * search with no results: a heading, a hint and a way forward.
 *
 * @example
 * ```tsx
 * <EmptyState
 *   title="Your cart is empty"
 *   description="Browse the shop and add something you like."
 *   action={<Button href="/shop">Continue shopping</Button>}
 * />
 * ```
 */
export function EmptyState(props: EmptyStateProps) {
  const rest = omit(props, 'title', 'description', 'icon', 'action', 'headingLevel', 'class');
  const Heading = dynamic(() => `h${props.headingLevel ?? 2}` as const);
  return (
    <div
      data-slot="empty-state"
      class={cn(
        'flex flex-col items-center gap-2 px-6 py-12 text-center text-balance text-foreground',
        props.class,
      )}
      {...rest}
    >
      <Show when={props.icon}>
        <div
          data-slot="empty-state-icon"
          class="mb-2 text-5xl leading-none text-muted-foreground [&_svg:not([class*='size-'])]:size-12"
          aria-hidden="true"
        >
          {props.icon}
        </div>
      </Show>
      <Heading class="m-0 text-xl font-semibold">{props.title}</Heading>
      <Show when={props.description}>
        <p class="m-0 max-w-[36ch] text-muted-foreground">{props.description}</p>
      </Show>
      <Show when={props.action}>
        <div class="mt-4">{props.action}</div>
      </Show>
    </div>
  );
}
