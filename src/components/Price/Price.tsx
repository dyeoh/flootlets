/*
 * Price: displays money as { amount, currency } in minor units (the shape
 * most payment APIs, gnerkulfloot's included, return), with an optional struck-through "was" price for sales.
 *
 * Pass the same `locale` everywhere the price renders (server and browser);
 * see formatMoney.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit, Show } from 'solid-js';

import { formatMoney, type Money } from '../../lib/money';
import { cn } from '../../lib/utils';

/** The current price; a sale turns it the destructive colour. */
export const priceVariants = cva('font-semibold in-data-sale:text-destructive', {
  variants: {
    size: { sm: 'text-sm', default: 'text-base', lg: 'text-2xl' },
  },
  defaultVariants: { size: 'default' },
});

/** Props for {@link Price}; anything else goes to its root `<span>`. */
export interface PriceProps
  extends JSX.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof priceVariants> {
  /** The price to pay, in minor units, as the API returns it. */
  amount: Money;
  /**
   * The original price, shown struck through when it is higher than `amount`
   * in the same currency; otherwise ignored.
   */
  compareAt?: Money | null;
  /**
   * BCP 47 locale, such as `'en-MY'`. Pass the same one on the server and in
   * the browser, or hydration breaks.
   * @defaultValue `'en'`
   */
  locale?: string;
  /**
   * What screen readers hear before each price in a sale, for translation.
   * @defaultValue `{ current: 'Sale price', original: 'Original price' }`
   */
  labels?: {
    /** Before the sale price. */
    current?: string;
    /** Before the struck-through original price. */
    original?: string;
  };
}

/**
 * A price from minor-unit money. In a sale the original price is struck
 * through and both are labelled, since a strike-through is silent to screen
 * readers.
 *
 * @example
 * ```tsx
 * <Price
 *   amount={{ amount: 2500, currency: 'MYR' }}
 *   compareAt={{ amount: 3500, currency: 'MYR' }}
 *   locale="en-MY"
 * />
 * ```
 */
export function Price(props: PriceProps) {
  const rest = omit(props, 'amount', 'compareAt', 'locale', 'size', 'labels', 'class');
  // Only a genuinely higher price in the same currency counts as a discount.
  const was = () => {
    const c = props.compareAt;
    return c?.currency === props.amount.currency && c.amount > props.amount.amount ? c : null;
  };
  return (
    <span
      data-slot="price"
      class={cn('inline-flex flex-wrap items-baseline gap-2 tabular-nums', props.class)}
      data-sale={was() ? '' : undefined}
      {...rest}
    >
      {/* Spaces between the parts are separate text nodes: screen readers and
          accessible-name computation keep those, but may trim spaces inside a span. */}
      <Show when={was()}>
        <span class="sr-only">{props.labels?.current ?? 'Sale price'}</span>{' '}
      </Show>
      <span data-slot="price-current" class={priceVariants({ size: props.size })}>
        {formatMoney(props.amount, props.locale)}
      </span>
      <Show when={was()}>
        {(original) => (
          <>
            {' '}
            <span class="sr-only">{props.labels?.original ?? 'Original price'}</span>{' '}
            <s data-slot="price-was" class="text-sm text-muted-foreground">
              {formatMoney(original(), props.locale)}
            </s>
          </>
        )}
      </Show>
    </span>
  );
}
