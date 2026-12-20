import { render, screen } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { Badge } from './Badge';

describe('Badge', () => {
  test('has a variant and keeps its text', () => {
    render(() => <Badge variant="destructive">Sold out</Badge>);
    const badge = screen.getByText('Sold out');
    expect(badge).toHaveAttribute('data-variant', 'destructive');
    expect(badge).toHaveClass('bg-destructive', 'text-destructive-foreground');
  });
});
