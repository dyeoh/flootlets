/*
 * ProductCard: a product in a grid or carousel. Compound, so shops arrange the
 * parts they need:
 *
 *   <ProductCard>
 *     <ProductCard.Image urls={p.thumbnail} />
 *     <ProductCard.Badges><StockBadge inStock={p.in_stock} /></ProductCard.Badges>
 *     <ProductCard.Title href={`/products/${p.slug}`}>{p.name}</ProductCard.Title>
 *     <ProductCard.Price amount={p.price_from} compareAt={p.compare_at} locale="en-MY" />
 *     <ProductCard.Actions><Button>Add to cart</Button></ProductCard.Actions>
 *   </ProductCard>
 *
 * The whole card is clickable through the title's link (its hit area is
 * stretched over the card), while screen readers hear one link with the
 * product name, not a card full of nested links. Actions sit above it, so
 * their own buttons still work. Presentational only: it fetches nothing.
 */
import { dynamic, type JSX } from '@solidjs/web';
import { omit } from 'solid-js';

import { cn } from '../../lib/utils';
import { Price, type PriceProps } from '../Price/Price';
import {
  type ImageUrls,
  ProductImage,
  productImageClass,
  productImageFallbackClass,
  type ProductImageProps,
} from '../ProductImage/ProductImage';

/** Props for {@link ProductCard}'s root: anything an `<article>` takes. */
export type ProductCardProps = JSX.HTMLAttributes<HTMLElement>;

function Root(props: ProductCardProps) {
  const rest = omit(props, 'class');
  return (
    <article
      data-slot="product-card"
      class={cn(
        // Where :has() works, the title link's focus ring outlines the whole
        // card (and the link drops its own). Elsewhere the link keeps its ring,
        // so focus is never invisible.
        'group/card relative flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground transition-[border-color,box-shadow] hover:border-input hover:shadow-md has-[[data-slot=product-card-link]:focus-visible]:outline-2 has-[[data-slot=product-card-link]:focus-visible]:outline-offset-2 has-[[data-slot=product-card-link]:focus-visible]:outline-ring motion-reduce:transition-none',
        props.class,
      )}
      {...rest}
    />
  );
}

/** Props for `ProductCard.Image`: {@link ProductImage}'s, with `urls` and `alt` optional. */
export interface ProductCardImageProps extends Omit<ProductImageProps, 'alt' | 'urls'> {
  /** The photo's sizes; `null` or missing shows an empty placeholder, so the grid still lines up. */
  urls?: ImageUrls | null;
  /** Usually leave empty: the title next to it already names the product. */
  alt?: string;
}

function Image(props: ProductCardImageProps) {
  const rest = omit(props, 'urls', 'alt', 'class');
  const image =
    'aspect-square transition-transform duration-300 group-hover/card:scale-[1.03] motion-reduce:transition-none';
  return (
    <div data-slot="product-card-media" class="order-first overflow-hidden rounded-md">
      {props.urls ? (
        <ProductImage
          urls={props.urls}
          alt={props.alt ?? ''}
          class={cn(image, props.class)}
          {...rest}
        />
      ) : (
        <span
          data-slot="product-image-fallback"
          class={cn(productImageClass, productImageFallbackClass, props.class)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

/** Props for `ProductCard.Title`; anything else goes to its heading. */
export interface ProductCardTitleProps extends JSX.HTMLAttributes<HTMLHeadingElement> {
  /** The product page. The whole card links here. */
  href: string;
  /**
   * Heading level, to fit the page outline.
   * @defaultValue `3`
   */
  level?: 2 | 3 | 4;
}

function Title(props: ProductCardTitleProps) {
  const rest = omit(props, 'href', 'level', 'class', 'children');
  const Heading = dynamic(() => `h${props.level ?? 3}` as const);
  return (
    <Heading
      data-slot="product-card-title"
      class={cn('m-0 text-base leading-tight font-semibold', props.class)}
      {...rest}
    >
      {/* The link's hit area is stretched over the whole card. */}
      <a
        data-slot="product-card-link"
        class="text-inherit no-underline after:absolute after:inset-0 after:z-0 after:rounded-[inherit] supports-[selector(:has(*))]:focus-visible:outline-none"
        href={props.href}
      >
        {props.children}
      </a>
    </Heading>
  );
}

function CardPrice(props: PriceProps) {
  const rest = omit(props, 'class');
  return <Price data-slot="product-card-price" class={props.class} {...rest} />;
}

function Badges(props: JSX.HTMLAttributes<HTMLDivElement>) {
  const rest = omit(props, 'class');
  return (
    <div
      data-slot="product-card-badges"
      class={cn('flex flex-wrap gap-1', props.class)}
      {...rest}
    />
  );
}

/** Buttons and controls; kept clickable above the card-wide link. */
function Actions(props: JSX.HTMLAttributes<HTMLDivElement>) {
  const rest = omit(props, 'class');
  return (
    <div
      data-slot="product-card-actions"
      class={cn(
        // Narrow cards: buttons shrink and their labels truncate rather than overflow.
        'relative z-10 mt-auto flex flex-wrap gap-2 pt-2 *:data-[slot=button]:min-w-0 *:data-[slot=button]:flex-auto [&_[data-slot=button-label]]:block [&_[data-slot=button-label]]:truncate',
        props.class,
      )}
      {...rest}
    />
  );
}

/**
 * A product in a grid or carousel. Compound, so shops arrange the parts they
 * need. The whole card is clickable through the title's link, while screen
 * readers hear one link named after the product; `Actions` stay clickable
 * above it.
 *
 * @example
 * ```tsx
 * <ProductCard>
 *   <ProductCard.Image urls={p.thumbnail} />
 *   <ProductCard.Badges><StockBadge inStock={p.in_stock} /></ProductCard.Badges>
 *   <ProductCard.Title href={`/products/${p.slug}`}>{p.name}</ProductCard.Title>
 *   <ProductCard.Price amount={p.price_from} compareAt={p.compare_at} locale="en-MY" />
 *   <ProductCard.Actions><Button>Add to cart</Button></ProductCard.Actions>
 * </ProductCard>
 * ```
 */
export const ProductCard = Object.assign(Root, { Image, Title, Price: CardPrice, Badges, Actions });
