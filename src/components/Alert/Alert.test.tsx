import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { Alert } from './Alert';

describe('Alert', () => {
  test('errors interrupt, other messages wait their turn', () => {
    render(() => (
      <>
        <Alert variant="destructive" title="Out of stock">
          Only 1 left.
        </Alert>
        <Alert variant="success">Saved.</Alert>
      </>
    ));
    expect(screen.getByRole('alert')).toHaveTextContent('Out of stock');
    expect(screen.getByRole('status')).toHaveTextContent('Saved.');
  });

  test('can be dismissed', async () => {
    const dismiss = vi.fn();
    render(() => <Alert onDismiss={dismiss}>Hello</Alert>);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(dismiss).toHaveBeenCalledOnce();
  });
});
