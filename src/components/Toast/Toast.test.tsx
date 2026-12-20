import { render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test } from 'vitest';

import { toast, Toaster } from './Toast';

describe('Toast', () => {
  afterEach(() => toast.clear());

  test('shows in the announced notifications region and can be closed', async () => {
    render(() => <Toaster />);
    toast({ title: 'Added to cart', description: 'Kuih Lapis × 2', variant: 'success' });
    const region = screen.getByRole('region', { name: /Notifications/ });
    const message = await screen.findByText('Added to cart');
    expect(region.contains(message)).toBe(true);
    expect(screen.getByText('Kuih Lapis × 2')).toBeInTheDocument();
    // Kobalte renders each toast as an announced status.
    expect(message.closest('[role="status"]')).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByText('Added to cart')).toBeNull());
  });

  test('toast.dismiss removes a specific toast', async () => {
    render(() => <Toaster />);
    const id = toast({ title: 'Saving…', persistent: true });
    await screen.findByText('Saving…');
    toast.dismiss(id);
    await waitFor(() => expect(screen.queryByText('Saving…')).toBeNull());
  });
});
