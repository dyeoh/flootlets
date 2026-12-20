import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { Button } from '../Button/Button';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  test('a heading, a hint and a way forward', async () => {
    const { container } = render(() => (
      <EmptyState
        title="Your cart is empty"
        description="Browse the shop and add something you like."
        icon="🛒"
        action={<Button href="/shop">Continue shopping</Button>}
        headingLevel={3}
      />
    ));
    expect(
      screen.getByRole('heading', { level: 3, name: 'Your cart is empty' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue shopping' })).toHaveAttribute(
      'href',
      '/shop',
    );
    expect(container.querySelector('[data-slot=empty-state-icon]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await expectNoAxeViolations(container);
  });
});
