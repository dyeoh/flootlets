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
  /** Spacing step between children: gap={4} is Tailwind's gap-4 (1rem). */
  gap?: Space;
}

const style = (vars: JSX.CSSProperties, own: JSX.HTMLAttributes<HTMLDivElement>['style']) => ({
  ...vars,
  ...(typeof own === 'object' ? own : {}),
});

export const stackVariants = cva('flex flex-col gap-(--gap)', {
  variants: {
    align: { stretch: '', start: 'items-start', center: 'items-center', end: 'items-end' },
  },
});

export interface StackProps
  extends JSX.HTMLAttributes<HTMLDivElement>, GapProps, VariantProps<typeof stackVariants> {}

/** Children in a column, evenly spaced. */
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

export interface ClusterProps
  extends JSX.HTMLAttributes<HTMLDivElement>, GapProps, VariantProps<typeof clusterVariants> {}

/** Children in a row that wraps, e.g. buttons or badges. */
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

export interface GridProps extends JSX.HTMLAttributes<HTMLDivElement>, GapProps {
  /**
   * Minimum column width (any CSS length). As many columns as fit, so a grid
   * adapts to its container rather than to fixed screen breakpoints.
   */
  minItemWidth?: string;
}

/** Responsive grid, e.g. of product cards. */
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
