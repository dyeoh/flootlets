import { fireEvent, render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { productImageUrls as urls } from '../../test/fixtures';
import { ProductImage } from './ProductImage';

describe('ProductImage', () => {
  test('serves the right size and reserves its space', () => {
    render(() => (
      <ProductImage urls={urls} alt="Red baju kurung, front" width={2400} height={1600} />
    ));
    const img = screen.getByRole('img', { name: 'Red baju kurung, front' });
    // Variants keep the aspect ratio: 400px and 1600px on the longest side.
    expect(img).toHaveAttribute('srcset', `${urls.thumb} 400w, ${urls.large} 1600w`);
    expect(img).toHaveAttribute('width', '2400');
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  test('small originals are described at their real width', () => {
    render(() => <ProductImage urls={urls} alt="x" width={300} height={600} />);
    expect(screen.getByRole('img')).toHaveAttribute(
      'srcset',
      `${urls.thumb} 200w, ${urls.large} 300w`,
    );
  });

  test('priority images load straight away', () => {
    render(() => <ProductImage urls={urls} alt="Hero" priority />);
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'eager');
  });

  test('a broken image becomes a labelled placeholder', () => {
    render(() => <ProductImage urls={urls} alt="Kuih lapis" />);
    fireEvent.error(screen.getByRole('img'));
    const placeholder = screen.getByRole('img', { name: 'Kuih lapis' });
    expect(placeholder.tagName).toBe('SPAN');
  });
});
