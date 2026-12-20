import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { productImageUrls as urls } from '../../test/fixtures';
import { Button } from '../Button/Button';
import { StockBadge } from '../StockBadge/StockBadge';
import { ProductCard } from './ProductCard';

describe('ProductCard', () => {
  const card = () => (
    <ProductCard>
      <ProductCard.Image urls={urls} />
      <ProductCard.Badges>
        <StockBadge inStock />
      </ProductCard.Badges>
      <ProductCard.Title href="/products/kuih-lapis">Kuih Lapis</ProductCard.Title>
      <ProductCard.Price
        amount={{ amount: 2500, currency: 'MYR' }}
        compareAt={{ amount: 3500, currency: 'MYR' }}
        locale="en-MY"
      />
      <ProductCard.Actions>
        <Button size="sm">Add to cart</Button>
      </ProductCard.Actions>
    </ProductCard>
  );

  test('one link named after the product, plus its own actions', () => {
    render(card);
    expect(screen.getByRole('article')).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAccessibleName('Kuih Lapis');
    expect(links[0]).toHaveAttribute('href', '/products/kuih-lapis');
    expect(screen.getByRole('heading', { level: 3, name: 'Kuih Lapis' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeInTheDocument();
  });

  test('the photo is decorative next to the name (no duplicate announcement)', () => {
    const { container } = render(card);
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });

  test('a product without photos still lays out', () => {
    const { container } = render(() => (
      <ProductCard>
        <ProductCard.Image urls={null} />
        <ProductCard.Title href="/p">No photo</ProductCard.Title>
      </ProductCard>
    ));
    expect(container.querySelector('[data-slot=product-image-fallback]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  test('has no accessibility violations', async () => {
    const { container } = render(card);
    await expectNoAxeViolations(container);
  });
});
