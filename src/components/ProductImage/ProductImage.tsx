/*
 * ProductImage: a product photo served in two sizes, a small "thumb" and a
 * "large" (gnerkulfloot's API serves 400px and 1600px WebPs). The browser picks the
 * smallest that looks sharp (srcset/sizes); width/height reserve the space so
 * the page doesn't jump while it loads; a broken image shows a placeholder.
 */
import type { JSX } from '@solidjs/web';
import { createSignal, omit, Show } from 'solid-js';

import { cn } from '../../lib/utils';

/** An image's two sizes (the `urls` object in gnerkulfloot API responses). */
export interface ImageUrls {
  thumb: string;
  large: string;
}

/** Props for {@link ProductImage}; anything else goes to its `<img>`. */
export interface ProductImageProps extends Omit<
  JSX.ImgHTMLAttributes<HTMLImageElement>,
  'src' | 'srcset'
> {
  /** The photo's two sizes; the browser picks the smaller one where it looks sharp. */
  urls: ImageUrls;
  /**
   * Describes the photo for people who can't see it ("Red baju kurung, front").
   * Required: pass "" only when the same information is already next to it,
   * like a product name in a card.
   */
  alt: string;
  /** The original image's width from the API; with `height`, reserves space and refines srcset. */
  width?: number;
  /** The original image's height from the API; with `width`, reserves space so the page doesn't jump. */
  height?: number;
  /**
   * Load straight away: for the main image above the fold. Others load lazily.
   * @defaultValue `false`
   */
  priority?: boolean;
  /**
   * What the placeholder shows if the image can't load.
   * @defaultValue the `alt` text
   */
  fallback?: JSX.Element;
}

/** The image box; also the empty placeholder ProductCard shows when a product has no photo. */
export const productImageClass = 'block h-auto w-full rounded-md bg-muted object-cover';
/** The placeholder shown instead of a photo that is missing or failed to load. */
export const productImageFallbackClass =
  'grid aspect-square place-items-center p-4 text-center text-sm text-muted-foreground';

const THUMB_MAX = 400;
const LARGE_MAX = 1600;

/** Pixel width of a variant whose longest side is at most `max`. */
function variantWidth(max: number, width?: number, height?: number): number {
  if (!width || !height) return max;
  return Math.min(width, Math.round((width * max) / Math.max(width, height)));
}

/**
 * A product photo that loads the smallest size that looks sharp, reserves
 * its space so the page doesn't jump, and becomes a labelled placeholder if
 * it can't load.
 *
 * @example
 * ```tsx
 * <ProductImage urls={product.images[0].urls} alt="Red baju kurung, front" width={2400} height={1600} />
 * ```
 */
export function ProductImage(props: ProductImageProps) {
  const rest = omit(
    props,
    'urls',
    'alt',
    'width',
    'height',
    'priority',
    'fallback',
    'class',
    'sizes',
  );
  const [failed, setFailed] = createSignal(false);
  const ratio = () =>
    props.width && props.height ? `${props.width} / ${props.height}` : undefined;
  return (
    <Show
      when={!failed()}
      fallback={
        <span
          data-slot="product-image-fallback"
          class={cn(productImageClass, productImageFallbackClass, props.class)}
          role={props.alt ? 'img' : undefined}
          aria-label={props.alt || undefined}
          aria-hidden={props.alt ? undefined : 'true'}
          style={{ 'aspect-ratio': ratio() }}
        >
          <span aria-hidden="true">{props.fallback ?? props.alt}</span>
        </span>
      }
    >
      <img
        data-slot="product-image"
        class={cn(productImageClass, props.class)}
        src={props.urls.large}
        srcset={`${props.urls.thumb} ${variantWidth(THUMB_MAX, props.width, props.height)}w, ${props.urls.large} ${variantWidth(LARGE_MAX, props.width, props.height)}w`}
        sizes={props.sizes ?? '(min-width: 64rem) 25vw, (min-width: 40rem) 50vw, 100vw'}
        alt={props.alt}
        width={props.width}
        height={props.height}
        loading={props.priority ? 'eager' : 'lazy'}
        decoding={props.priority ? 'sync' : 'async'}
        fetchpriority={props.priority ? 'high' : undefined}
        onError={() => setFailed(true)}
        {...rest}
      />
    </Show>
  );
}
