import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { Spinner } from './Spinner';

describe('Spinner', () => {
  test('is a labelled status', () => {
    render(() => <Spinner label="Loading products" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading products');
  });

  test('decorative spinners are hidden from assistive technology', () => {
    const { container } = render(() => <Spinner decorative />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});
