import { render, screen, waitFor } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { createSignal } from 'solid-js';
import { describe, expect, test, vi } from 'vitest';

import { submitted } from '../../test/form';
import { QuantityStepper } from './QuantityStepper';

describe('QuantityStepper', () => {
  test('is a labelled spinbutton that steps within its limits', async () => {
    const change = vi.fn();
    render(() => <QuantityStepper label="Quantity" defaultValue={2} max={3} onChange={change} />);
    const input = screen.getByRole('spinbutton', { name: 'Quantity' });
    const plus = screen.getByRole('button', { name: 'Increase quantity' });
    const minus = screen.getByRole('button', { name: 'Decrease quantity' });
    expect(input).toHaveValue('2');

    await userEvent.click(plus);
    expect(input).toHaveValue('3');
    expect(change).toHaveBeenLastCalledWith(3);
    expect(plus).toBeDisabled(); // at max: stock left

    await userEvent.click(minus);
    await userEvent.click(minus);
    expect(input).toHaveValue('1');
    expect(minus).toBeDisabled(); // min defaults to 1
  });

  test('onChange reports real changes only, never the starting value', async () => {
    const change = vi.fn();
    render(() => (
      <>
        <QuantityStepper label="Controlled" value={2} onChange={change} />
        <QuantityStepper label="Uncontrolled" defaultValue={3} onChange={change} />
      </>
    ));
    expect(change).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Increase uncontrolled' }));
    expect(change).toHaveBeenCalledExactlyOnceWith(4);
  });

  test('announces changes made with the buttons', async () => {
    render(() => <QuantityStepper label="Quantity" defaultValue={1} />);
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    // Scoped to the stepper: Kobalte 2 keeps live regions of its own in <body>.
    const live = screen
      .getByRole('spinbutton', { name: 'Quantity' })
      .closest('[data-slot="quantity-stepper"]')!
      .querySelector('[aria-live="polite"]');
    expect(live).toHaveTextContent('Quantity: 2');
  });

  test('arrow keys on the input work like a native spinbutton', async () => {
    render(() => <QuantityStepper label="Quantity" defaultValue={1} max={10} />);
    const input = screen.getByRole('spinbutton', { name: 'Quantity' });
    input.focus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(input).toHaveValue('3');
  });

  test('disabled: nothing steps, and the whole stepper dims once', async () => {
    const change = vi.fn();
    render(() => <QuantityStepper label="Quantity" defaultValue={2} disabled onChange={change} />);
    const input = screen.getByRole('spinbutton', { name: 'Quantity' });
    const plus = screen.getByRole('button', { name: 'Increase quantity' });
    const minus = screen.getByRole('button', { name: 'Decrease quantity' });
    const root = input.closest('[data-slot="quantity-stepper"]')!;
    expect(root).toHaveAttribute('data-disabled');
    expect(input).toBeDisabled();
    expect(plus).toBeDisabled();
    expect(minus).toBeDisabled();
    await userEvent.click(plus);
    expect(input).toHaveValue('2');
    expect(change).not.toHaveBeenCalled();
    // The bordered stepper dims (number included); −/+ don't dim again inside it.
    expect(plus.parentElement).toHaveClass('group-data-disabled/stepper:opacity-50');
    expect(plus).toHaveClass('not-in-data-disabled:disabled:opacity-50');
    expect(plus).not.toHaveClass('disabled:pointer-events-none'); // keeps the not-allowed cursor
  });

  test('the field is only as wide as its content, unless the caller says otherwise', () => {
    render(() => (
      <>
        <QuantityStepper label="Fitted" />
        <QuantityStepper label="Full" class="w-full" />
      </>
    ));
    const root = (name: string) =>
      screen.getByRole('spinbutton', { name }).closest('[data-slot="quantity-stepper"]')!;
    expect(root('Fitted')).toHaveClass('w-fit');
    expect(root('Full')).toHaveClass('w-full');
    expect(root('Full')).not.toHaveClass('w-fit');
  });

  test('controlled value, translations and form submission', async () => {
    const [qty, setQty] = createSignal(2);
    const { container } = render(() => (
      <form>
        <QuantityStepper
          label="Kuantiti"
          name="qty"
          value={qty()}
          onChange={setQty}
          labels={{ decrement: 'Kurangkan', increment: 'Tambah' }}
        />
      </form>
    ));
    const input = screen.getByRole('spinbutton', { name: 'Kuantiti' });
    expect(input).toHaveValue('2'); // shows the controlled value, not a default
    await userEvent.click(screen.getByRole('button', { name: 'Tambah' }));
    expect(qty()).toBe(3);
    expect(input).toHaveValue('3');
    setQty(7); // the owner changes it, e.g. the cart was updated elsewhere
    await waitFor(() => expect(input).toHaveValue('7'));
    expect(submitted(container.querySelector('form')!)).toEqual({ qty: '7' });
  });
});
