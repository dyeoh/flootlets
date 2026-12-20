/*
 * Badge: a short label such as "New", "Sale" or "Sold out". Colour is never
 * the only signal: the text says what it means. Variants follow shadcn/ui,
 * plus success and warning.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit } from 'solid-js';

import { cn } from '../../lib/utils';

/**
 * Badge's classes by variant, for a link or button that should look like one.
 *
 * @example
 * ```tsx
 * <a href="/sale" class={badgeVariants({ variant: 'destructive' })}>Sale</a>
 * ```
 */
export const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-transparent bg-secondary text-secondary-foreground',
        destructive: 'border-transparent bg-destructive text-destructive-foreground',
        outline: 'text-foreground',
        success: 'border-transparent bg-success text-success-foreground',
        warning: 'border-transparent bg-warning text-warning-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

/** Props for {@link Badge}: a `variant`, plus anything a `<span>` takes. */
export interface BadgeProps
  extends JSX.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

/**
 * A short label. Its text must say what the colour means, since colour alone
 * doesn't reach everyone.
 *
 * @example
 * ```tsx
 * <Badge variant="success">In stock</Badge>
 * ```
 */
export function Badge(props: BadgeProps) {
  const rest = omit(props, 'variant', 'class');
  return (
    <span
      data-slot="badge"
      data-variant={props.variant ?? 'default'}
      class={cn(badgeVariants({ variant: props.variant }), props.class)}
      {...rest}
    />
  );
}
