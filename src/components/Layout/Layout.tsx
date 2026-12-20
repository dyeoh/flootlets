/*
 * Layout helpers: Stack (vertical), Cluster (wrapping row) and Grid
 * (responsive columns). Gaps are steps on Tailwind's spacing scale; a gap-*
 * class passed in `class` overrides them.
 */
import type { JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import { omit } from 'solid-js';

import { type Space, space } from '../../lib/space';
import { cn } from '../../lib/utils';

interface GapProps {
  /** Spacing step between children: `gap={4}` is Tailwind's `gap-4` (1rem). */
  gap?: Space;
}

const style = (vars: JSX.CSSProperties, own: JSX.HTMLAttributes<HTMLDivElement>['style']) => ({
  ...vars,
  ...(typeof own === 'object' ? own : {}),
});

/**
 * Stack's classes by alignment. Its gap comes from the `--gap` variable,
 * which {@link Stack} sets from its `gap` prop.
 */
export const stackVariants = cva('flex flex-col gap-(--gap)', {
  variants: {
    align: { stretch: '', start: 'items-start', center: 'items-center', end: 'items-end' },
  },
});

/** Props for {@link Stack}; anything else goes to its `<div>`. */
export interface StackProps
  extends JSX.HTMLAttributes<HTMLDivElement>, GapProps, VariantProps<typeof stackVariants> {
  /**
   * Spacing step between children: `gap={4}` is Tailwind's `gap-4` (1rem).
   * @defaultValue `4`
   */
  gap?: Space;
}

/**
 * Children in a column, evenly spaced. A `gap-*` class overrides `gap`.
 *
 * @example
 * ```tsx
 * <Stack gap={6}>
 *   <h2>Delivery</h2>
 *   <TextField label="Address" />
 * </Stack>
 * ```
 */
export function Stack(props: StackProps) {
  const rest = omit(props, 'gap', 'align', 'class', 'style');
  return (
    <div
      data-slot="stack"
      class={cn(stackVariants({ align: props.align }), props.class)}
      style={style({ '--gap': space(props.gap ?? 4) }, props.style)}
      {...rest}
    />
  );
}

/**
 * Cluster's classes by justification and alignment. Its gap comes from the
 * `--gap` variable, which {@link Cluster} sets from its `gap` prop.
 */
export const clusterVariants = cva('flex flex-wrap gap-(--gap)', {
  variants: {
    justify: {
      start: '',
      center: 'justify-center',
      end: 'justify-end',
      between: 'justify-between',
    },
    align: {
      start: 'items-start',
      center: 'items-center',
      end: 'items-end',
      baseline: 'items-baseline',
    },
  },
  defaultVariants: { align: 'center' },
});

/** Props for {@link Cluster}; anything else goes to its `<div>`. */
export interface ClusterProps
  extends JSX.HTMLAttributes<HTMLDivElement>, GapProps, VariantProps<typeof clusterVariants> {
  /**
   * Spacing step between children: `gap={4}` is Tailwind's `gap-4` (1rem).
   * @defaultValue `2`
   */
  gap?: Space;
}

/**
 * Children in a row that wraps, such as buttons or badges, centred on the
 * cross axis unless `align` says otherwise.
 *
 * @example
 * ```tsx
 * <Cluster justify="end">
 *   <Button variant="outline">Cancel</Button>
 *   <Button>Save</Button>
 * </Cluster>
 * ```
 */
export function Cluster(props: ClusterProps) {
  const rest = omit(props, 'gap', 'justify', 'align', 'class', 'style');
  return (
    <div
      data-slot="cluster"
      class={cn(clusterVariants({ justify: props.justify, align: props.align }), props.class)}
      style={style({ '--gap': space(props.gap ?? 2) }, props.style)}
      {...rest}
    />
  );
}

/** Props for {@link Grid}; anything else goes to its `<div>`. */
export interface GridProps extends JSX.HTMLAttributes<HTMLDivElement>, GapProps {
  /**
   * Spacing step between children: `gap={4}` is Tailwind's `gap-4` (1rem).
   * @defaultValue `4`
   */
  gap?: Space;
  /**
   * Minimum column width (any CSS length). As many columns as fit, so a grid
   * adapts to its container rather than to fixed screen breakpoints.
   * @defaultValue `'14rem'`
   */
  minItemWidth?: string;
}

/**
 * A responsive grid, such as of product cards: as many columns of at least
 * `minItemWidth` as the container fits, with no breakpoints to maintain.
 *
 * @example
 * ```tsx
 * <Grid minItemWidth="12rem">
 *   <For each={products}>{(product) => <ProductCard>…</ProductCard>}</For>
 * </Grid>
 * ```
 */
export function Grid(props: GridProps) {
  const rest = omit(props, 'gap', 'minItemWidth', 'class', 'style');
  return (
    <div
      data-slot="grid"
      // min() keeps one column from overflowing a container narrower than the minimum.
      class={cn(
        'grid grid-cols-[repeat(auto-fill,minmax(min(var(--min-item-width),100%),1fr))] gap-(--gap)',
        props.class,
      )}
      style={style(
        { '--gap': space(props.gap ?? 4), '--min-item-width': props.minItemWidth ?? '14rem' },
        props.style,
      )}
      {...rest}
    />
  );
}
