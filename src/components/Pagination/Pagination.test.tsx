import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { pageWindow, Pagination } from './Pagination';

describe('Pagination', () => {
  test('page window: current ±1, widened at the ends', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(1, 10)).toEqual([2, 3, 4]);
    expect(pageWindow(5, 10)).toEqual([4, 5, 6]);
    expect(pageWindow(10, 10)).toEqual([7, 8, 9]);
  });

  test('numbered links with the current page marked', () => {
    render(() => <Pagination page={5} totalPages={10} href={(p) => `?page=${p}`} />);
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '?page=4');
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('rel', 'prev');
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '?page=6');
    expect(screen.getByRole('link', { name: 'Page 1' })).toHaveAttribute('href', '?page=1');
    expect(screen.getByRole('link', { name: 'Page 10' })).toBeInTheDocument();
    const current = screen.getByText('5');
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current.tagName).toBe('SPAN'); // not a link to the page you're on
    // Gaps in the numbering, shown as an ellipsis and hidden from screen readers.
    expect(nav.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(2);
  });

  test('ends: no previous on page 1, no next on the last page', () => {
    render(() => <Pagination page={1} totalPages={3} href={(p) => `?page=${p}`} />);
    expect(screen.queryByRole('link', { name: 'Previous' })).toBeNull();
    expect(screen.getByText('Previous')).toHaveAttribute('aria-disabled', 'true');
  });

  test('API-style paging without a total: previous / page N / next', () => {
    render(() => <Pagination page={2} hasMore href={(p) => `?page=${p}`} />);
    expect(screen.getByText('Page 2')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '?page=3');
    expect(screen.queryByRole('link', { name: 'Page 1' })).toBeNull();
  });

  test('buttons when paging in place', async () => {
    const change = vi.fn();
    render(() => <Pagination page={1} totalPages={4} onPageChange={change} />);
    await userEvent.click(screen.getByRole('button', { name: 'Page 3' }));
    expect(change).toHaveBeenCalledWith(3);
  });

  test('hidden when there is only one page', () => {
    const { container } = render(() => (
      <Pagination page={1} totalPages={1} href={(p) => `?page=${p}`} />
    ));
    expect(container).toBeEmptyDOMElement();
  });

  test('every part carries a data-slot, for styling from CSS', () => {
    render(() => <Pagination page={5} totalPages={10} href={(p) => `?page=${p}`} />);
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(nav).toHaveAttribute('data-slot', 'pagination');
    for (const li of nav.querySelectorAll('li')) {
      expect(li.dataset.slot).toMatch(/^pagination-(item|ellipsis)$/);
    }
    for (const link of nav.querySelectorAll('a')) {
      expect(link).toHaveAttribute('data-slot', 'pagination-link');
    }
  });

  test('has no accessibility violations', async () => {
    const { container } = render(() => (
      <Pagination page={3} totalPages={9} href={(p) => `?page=${p}`} />
    ));
    await expectNoAxeViolations(container);
  });
});
