/*
 * Pagination: move between pages of a list, e.g. product search results.
 *
 * With `href`, pages are real links (?page=2): they work before JavaScript
 * loads and search engines can follow them. With `onPageChange` they're
 * buttons, for lists that page in place.
 *
 * Numbered when `totalPages` is known (current ±1, first and last, with
 * ellipses; logic from qilin/mercury). The gnerkulfloot API returns `has_more`
 * instead of a total, so without `totalPages` it shows Previous / Page N / Next.
 * Styled from buttonVariants, as shadcn/ui's Pagination: ghost links, the
 * current page outlined.
 */
import type { JSX } from '@solidjs/web';
import { For, omit, Show } from 'solid-js';

import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon } from '../../lib/icons';
import { cn } from '../../lib/utils';
import { buttonVariants } from '../Button/Button';

const pageClass = 'w-auto min-w-9 px-2 tabular-nums';
const edgeClass = 'gap-1 px-2.5';

/**
 * The page numbers to show around `current`: current ±1, widened at the ends
 * so there are always up to five. First and last are added by the component.
 *
 * @example
 * ```ts
 * pageWindow(5, 10); // [4, 5, 6]
 * pageWindow(1, 10); // [2, 3, 4]
 * ```
 */
export function pageWindow(current: number, total: number): number[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  let start = current - 1;
  let end = current + 1;
  if (start < 2) {
    start = 2;
    end = 4;
  }
  if (end > total - 1) {
    end = total - 1;
    start = total - 3;
  }
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

interface PaginationLabels {
  nav: string;
  previous: string;
  next: string;
  page: (page: number) => string;
}

const DEFAULT_LABELS: PaginationLabels = {
  nav: 'Pagination',
  previous: 'Previous',
  next: 'Next',
  page: (page) => `Page ${page}`,
};

/** Props for {@link Pagination}; anything else goes to its `<nav>`. */
export interface PaginationProps extends Omit<JSX.HTMLAttributes<HTMLElement>, 'onChange'> {
  /** The current page, counting from 1. */
  page: number;
  /** Total pages, if known: shows numbered pages. */
  totalPages?: number;
  /** Without `totalPages`: whether there's a next page (the API's `has_more`). */
  hasMore?: boolean;
  /**
   * Builds each page's URL, such as `(p) => '?page=' + p`. Pages become links,
   * which work before JavaScript loads and which search engines follow.
   */
  href?: (page: number) => string;
  /** Called with the new page when pages are buttons (no `href`). */
  onPageChange?: (page: number) => void;
  /** Text for translation: the nav's name, Previous, Next and each page's name. */
  labels?: Partial<PaginationLabels>;
}

/**
 * Previous and next links with page numbers around the current page. Hidden
 * when there is only one page.
 *
 * @example
 * ```tsx
 * <Pagination page={page()} totalPages={12} href={(p) => '?page=' + p} />
 * <Pagination page={page()} hasMore={result.has_more} onPageChange={setPage} />
 * ```
 */
export function Pagination(props: PaginationProps) {
  const rest = omit(
    props,
    'page',
    'totalPages',
    'hasMore',
    'href',
    'onPageChange',
    'labels',
    'class',
  );
  const labels = () => ({ ...DEFAULT_LABELS, ...props.labels });
  const total = () => props.totalPages;
  const hasNext = () => (total() !== undefined ? props.page < total()! : Boolean(props.hasMore));
  const hasPrev = () => props.page > 1;
  const pages = () => (total() !== undefined ? pageWindow(props.page, total()!) : []);
  const visible = () => (total() !== undefined ? total()! > 1 : hasPrev() || hasNext());

  const PageLink = (p: {
    page: number;
    children: JSX.Element;
    label?: string;
    rel?: string;
    class?: string;
  }) => (
    <Show
      when={props.href}
      fallback={
        <button
          data-slot="pagination-link"
          type="button"
          class={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), p.class)}
          aria-label={p.label}
          onClick={() => props.onPageChange?.(p.page)}
        >
          {p.children}
        </button>
      }
    >
      {(href) => (
        <a
          data-slot="pagination-link"
          class={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), p.class)}
          href={href()(p.page)}
          aria-label={p.label}
          rel={p.rel}
        >
          {p.children}
        </a>
      )}
    </Show>
  );

  // Chevrons point the way the page moves, mirrored for right-to-left pages.
  const Edge = (p: { page: number; enabled: boolean; text: string; rel: 'prev' | 'next' }) => {
    const content = () => (
      <>
        <Show when={p.rel === 'prev'}>
          <ChevronLeftIcon class="rtl:-scale-x-100" />
        </Show>
        {p.text}
        <Show when={p.rel === 'next'}>
          <ChevronRightIcon class="rtl:-scale-x-100" />
        </Show>
      </>
    );
    return (
      <li data-slot="pagination-item">
        <Show
          when={p.enabled}
          fallback={
            <span
              class={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), edgeClass, 'w-auto')}
              aria-disabled="true"
            >
              {content()}
            </span>
          }
        >
          <PageLink page={p.page} rel={p.rel} class={cn(edgeClass, 'w-auto')}>
            {content()}
          </PageLink>
        </Show>
      </li>
    );
  };

  const Numbered = (p: { page: number }) => (
    <li data-slot="pagination-item">
      <Show
        when={p.page !== props.page}
        fallback={
          <span
            class={cn(buttonVariants({ variant: 'outline', size: 'icon' }), pageClass)}
            aria-current="page"
            aria-label={labels().page(p.page)}
          >
            {p.page}
          </span>
        }
      >
        <PageLink page={p.page} label={labels().page(p.page)} class={pageClass}>
          {p.page}
        </PageLink>
      </Show>
    </li>
  );

  const Ellipsis = () => (
    <li
      data-slot="pagination-ellipsis"
      class="flex size-9 items-center justify-center text-muted-foreground"
      aria-hidden="true"
    >
      <EllipsisIcon class="size-4" />
    </li>
  );

  return (
    <Show when={visible()}>
      <nav
        data-slot="pagination"
        class={cn('mx-auto flex w-full justify-center', props.class)}
        aria-label={labels().nav}
        {...rest}
      >
        <ul class="m-0 flex list-none flex-wrap items-center gap-1 p-0">
          <Edge page={props.page - 1} enabled={hasPrev()} text={labels().previous} rel="prev" />
          <Show
            when={total() !== undefined}
            fallback={
              <li data-slot="pagination-item">
                <span
                  class={buttonVariants({ variant: 'outline', size: 'default' })}
                  aria-current="page"
                >
                  {labels().page(props.page)}
                </span>
              </li>
            }
          >
            <Show when={pages()[0]! > 1}>
              <Numbered page={1} />
            </Show>
            <Show when={pages()[0]! > 2}>
              <Ellipsis />
            </Show>
            <For each={pages()}>{(p) => <Numbered page={p} />}</For>
            <Show when={pages()[pages().length - 1]! < total()! - 1}>
              <Ellipsis />
            </Show>
            <Show when={pages()[pages().length - 1]! < total()!}>
              <Numbered page={total()!} />
            </Show>
          </Show>
          <Edge page={props.page + 1} enabled={hasNext()} text={labels().next} rel="next" />
        </ul>
      </nav>
    </Show>
  );
}
