import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { StockBadge } from './StockBadge';

describe('StockBadge', () => {
  test('says it in words, translatable', () => {
    render(() => (
      <>
        <StockBadge inStock />
        <StockBadge inStock={false} labels={{ soldOut: 'Habis dijual' }} />
      </>
    ));
    expect(screen.getByText('In stock')).toHaveAttribute('data-variant', 'success');
    expect(screen.getByText('Habis dijual')).toHaveAttribute('data-variant', 'destructive');
  });
});
