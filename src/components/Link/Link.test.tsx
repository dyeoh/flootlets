import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { Link } from './Link';

describe('Link', () => {
  test('external links open safely in a new tab and say so', () => {
    render(() => (
      <Link href="https://example.com" external>
        Supplier
      </Link>
    ));
    const link = screen.getByRole('link', { name: 'Supplier (opens in a new tab)' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
