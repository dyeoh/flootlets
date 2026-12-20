import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { RadioGroup } from './RadioGroup';

describe('RadioGroup', () => {
  const options = [
    { value: 'delivery', label: 'Delivery', description: 'Pos Laju, 2–4 days' },
    { value: 'pickup', label: 'Pickup' },
  ];

  test('is a labelled group navigated with arrow keys', async () => {
    const change = vi.fn();
    render(() => (
      <RadioGroup
        label="How do you want it?"
        options={options}
        defaultValue="delivery"
        onChange={change}
      />
    ));
    expect(screen.getByRole('radiogroup', { name: 'How do you want it?' })).toBeInTheDocument();
    const delivery = screen.getByRole('radio', { name: 'Delivery' });
    expect(delivery).toBeChecked();
    expect(delivery).toHaveAccessibleDescription('Pos Laju, 2–4 days');
    delivery.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Pickup' })).toBeChecked();
    expect(change).toHaveBeenCalledWith('pickup');
  });
});
