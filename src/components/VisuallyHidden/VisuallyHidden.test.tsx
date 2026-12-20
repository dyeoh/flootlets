import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { VisuallyHidden } from './VisuallyHidden';

describe('VisuallyHidden', () => {
  test('names an icon-only button', () => {
    render(() => (
      <button>
        <VisuallyHidden>Close</VisuallyHidden>
        <span aria-hidden="true">×</span>
      </button>
    ));
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
});
