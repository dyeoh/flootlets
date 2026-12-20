import { render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { submitted } from '../../test/form';
import { Select } from './Select';

describe('Select', () => {
  const sizes = [
    { value: 's', label: 'Small' },
    { value: 'm', label: 'Medium' },
    { value: 'l', label: 'Large', disabled: true },
  ];

  test('opens with the keyboard and picks an option', async () => {
    const change = vi.fn();
    render(() => (
      <Select label="Size" options={sizes} onChange={change} placeholder="Pick a size" />
    ));
    const trigger = screen.getByRole('button', { name: /Size/ });
    expect(trigger).toHaveTextContent('Pick a size');
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    const listbox = await screen.findByRole('listbox');
    expect(listbox).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Large' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('option', { name: 'Medium' }));
    expect(change).toHaveBeenCalledWith('m');
    await waitFor(() => expect(trigger).toHaveTextContent('Medium'));
  });

  test('controlled value and native form submission', () => {
    const { container } = render(() => (
      <form>
        <Select label="Size" name="size" options={sizes} value="s" />
      </form>
    ));
    expect(screen.getByRole('button', { name: /Size/ })).toHaveTextContent('Small');
    expect(submitted(container.querySelector('form')!)).toEqual({ size: 's' });
  });
});
