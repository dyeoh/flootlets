/*
 * StockBadge: "In stock" or "Sold out" from a boolean, such as the `in_stock`
 * field gnerkulfloot's storefront API returns (exact counts stay private).
 */
import { omit } from 'solid-js';

import { Badge, type BadgeProps } from '../Badge/Badge';

/** Props for {@link StockBadge}: a `Badge`'s, with the variant and text set for you. */
export interface StockBadgeProps extends Omit<BadgeProps, 'variant' | 'children'> {
  /** Whether it can be bought now, such as the API's `in_stock`. */
  inStock: boolean;
  /**
   * Text for each state, for translation.
   * @defaultValue `{ inStock: 'In stock', soldOut: 'Sold out' }`
   */
  labels?: {
    /** Shown when `inStock` is true. */
    inStock?: string;
    /** Shown when `inStock` is false. */
    soldOut?: string;
  };
}

/**
 * "In stock" or "Sold out" from a boolean, in words as well as colour. Exact
 * stock counts stay private.
 *
 * @example
 * ```tsx
 * <StockBadge inStock={product.in_stock} labels={{ soldOut: 'Habis dijual' }} />
 * ```
 */
export function StockBadge(props: StockBadgeProps) {
  const rest = omit(props, 'inStock', 'labels');
  return (
    <Badge variant={props.inStock ? 'success' : 'destructive'} {...rest}>
      {props.inStock
        ? (props.labels?.inStock ?? 'In stock')
        : (props.labels?.soldOut ?? 'Sold out')}
    </Badge>
  );
}
