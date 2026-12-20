import { render } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { Skeleton } from './Skeleton';

describe('Skeleton', () => {
  test('is hidden from screen readers and sized as asked', () => {
    const { container } = render(() => <Skeleton width="10rem" height="2rem" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el.style.inlineSize).toBe('10rem');
  });
});
