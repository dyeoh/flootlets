import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { submitted } from '../../test/form';
import { Checkbox } from './Checkbox';

describe('Checkbox', () => {
  test('toggles from its label and submits when checked', async () => {
    const change = vi.fn();
    const { container } = render(() => (
      <form>
        <Checkbox label="Send me offers" name="offers" onChange={change} />
      </form>
    ));
    const box = screen.getByRole('checkbox', { name: 'Send me offers' });
    expect(box).not.toBeChecked();
    await userEvent.click(screen.getByText('Send me offers'));
    expect(box).toBeChecked();
    expect(change).toHaveBeenCalledWith(true);
    expect(submitted(container.querySelector('form')!)).toEqual({ offers: 'on' });
  });

  test('errors are announced with the checkbox', () => {
    render(() => <Checkbox label="I accept the terms" error="Please accept the terms" required />);
    const box = screen.getByRole('checkbox', { name: 'I accept the terms' });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription('Please accept the terms');
  });
});
