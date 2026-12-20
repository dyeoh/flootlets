/*
 * Button: actions, and with `href` a link that looks like a button (which
 * still navigates without JavaScript). Variants and sizes follow shadcn/ui.
 *
 * Fixes from earlier projects: defaults to type="button" so it never submits
 * a form by accident; `loading` keeps the button focusable and its width
 * stable, blocks clicks and sets aria-busy; there's always a focus ring.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { createMemo, omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';
import { Spinner } from '../Spinner/Spinner';

/**
 * Button's classes by variant and size, for an element that should look like
 * a button but can't be one (a Kobalte trigger, a router's link).
 *
 * @example
 * ```tsx
 * <RouterLink href="/cart" class={buttonVariants({ variant: 'outline', size: 'sm' })}>
 *   Cart
 * </RouterLink>
 * ```
 */
export const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap no-underline transition-[color,background-color,border-color,box-shadow] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:not-data-loading:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
        destructive: 'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90',
        outline:
          'border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50',
        secondary: 'bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80',
        ghost: 'hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[svg]:px-3',
        sm: 'h-8 gap-1.5 px-3 has-[svg]:px-2.5',
        lg: 'h-10 px-6 has-[svg]:px-4',
        icon: 'size-9',
      },
      fullWidth: { true: 'w-full' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

interface ButtonOwnProps extends VariantProps<typeof buttonVariants> {
  /** Shows a spinner, sets aria-busy and ignores clicks, keeping focus and width. */
  loading?: boolean;
}

/** Button without `href`: a `<button>`, with every `<button>` attribute. */
export type ButtonAsButtonProps = ButtonOwnProps &
  JSX.ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
/**
 * Button with `href`: an `<a>` that looks like a button. `disabled` keeps it
 * focusable but stops it navigating, since links have no disabled state.
 */
export type ButtonAsLinkProps = ButtonOwnProps &
  JSX.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; disabled?: boolean };
/** Props for {@link Button}: a button, or a link when `href` is given. */
export type ButtonProps = ButtonAsButtonProps | ButtonAsLinkProps;

/**
 * An action, or with `href` a link styled as one (it still navigates before
 * JavaScript loads). It is `type="button"` unless you say otherwise, so it
 * never submits a form by accident.
 *
 * @example
 * ```tsx
 * <Button onClick={addToCart} loading={adding()}>Add to cart</Button>
 * <Button href="/checkout" variant="outline">Checkout</Button>
 * ```
 */
export function Button(props: ButtonProps) {
  // Everything the component handles itself is left out of what is forwarded.
  const rest = omit(
    props,
    'variant',
    'size',
    'loading',
    'fullWidth',
    'class',
    'children',
    'onClick',
    'disabled',
    'type',
    'href',
  );

  // A memo, not a plain function: the click guard reads it outside any reactive
  // root, and `disabled` may be a getter that creates a computation when read
  // (Kobalte passes one when this Button is a dialog's trigger).
  const inert = createMemo(() => Boolean(props.loading || props.disabled));
  const attrs = () => ({
    'data-variant': props.variant ?? 'default',
    'data-size': props.size ?? 'default',
    'data-loading': props.loading ? '' : undefined,
    'aria-busy': props.loading ? ('true' as const) : undefined,
    class: cn(
      buttonVariants({ variant: props.variant, size: props.size, fullWidth: props.fullWidth }),
      props.class,
    ),
  });

  // Loading and disabled links keep their focus but stop acting.
  const guard = (event: MouseEvent) => {
    if (inert()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    }
    return false;
  };

  const content = (
    <>
      {/* While loading, the label stays (keeping the width) but is invisible. */}
      <span data-slot="button-label" class="contents in-data-loading:invisible">
        {props.children}
      </span>
      <Show when={props.loading}>
        <span class="absolute inset-0 grid place-items-center">
          <Spinner decorative size={props.size === 'lg' ? 'default' : 'sm'} />
        </span>
      </Show>
    </>
  );

  return (
    <Show
      when={props.href !== undefined}
      fallback={
        <button
          data-slot="button"
          {...attrs()}
          {...(rest as JSX.ButtonHTMLAttributes<HTMLButtonElement>)}
          // Without `href` the caller's props are the button shape.
          type={(props as ButtonAsButtonProps).type ?? 'button'}
          // A loading button stays focusable (aria-disabled), so keyboard
          // users don't lose their place; a disabled one is truly disabled.
          disabled={props.disabled && !props.loading}
          aria-disabled={props.loading ? 'true' : undefined}
          onClick={(event) => {
            if (guard(event)) return;
            if (typeof props.onClick === 'function')
              (props.onClick as (e: MouseEvent) => void)(event);
          }}
        >
          {content}
        </button>
      }
    >
      <a
        data-slot="button"
        {...attrs()}
        {...(rest as JSX.AnchorHTMLAttributes<HTMLAnchorElement>)}
        href={inert() ? undefined : props.href}
        role={inert() ? 'link' : undefined}
        aria-disabled={inert() ? 'true' : undefined}
        onClick={(event) => {
          if (guard(event)) return;
          if (typeof props.onClick === 'function')
            (props.onClick as (e: MouseEvent) => void)(event);
        }}
      >
        {content}
      </a>
    </Show>
  );
}
