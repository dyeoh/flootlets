/*
 * StockBadge: "In stock" or "Sold out" from a boolean, such as the `in_stock`
 * field gnerkulfloot's storefront API returns (exact counts stay private).
 */
import { omit } from 'solid-js';

import { Badge, type BadgeProps } from '../Badge/Badge';

export interface StockBadgeProps extends Omit<BadgeProps, 'variant' | 'children'> {
  inStock: boolean;
  /** Text for each state, for translation. */
  labels?: { inStock?: string; soldOut?: string };
}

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
