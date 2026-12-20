import { render, screen } from '@solidjs/testing-library';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';

import { submitted } from '../../test/form';
import { TextArea, TextField } from './TextField';

describe('TextField', () => {
  test('is labelled, described and reports errors accessibly', () => {
    render(() => (
      <TextField
        label="Email"
        description="We send your receipt here."
        error="Enter an email address"
        type="email"
      />
    ));
    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(
      /We send your receipt here\.\s*Enter an email address/,
    );
  });

  test('without an error it is valid and shows no message', () => {
    render(() => <TextField label="Name" />);
    expect(screen.getByRole('textbox')).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText(/Enter/)).toBeNull();
  });

  test('reports typing and submits with its form', async () => {
    const change = vi.fn();
    const { container } = render(() => (
      <form>
        <TextField label="Name" name="name" onChange={change} />
      </form>
    ));
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Siti');
    expect(change).toHaveBeenLastCalledWith('Siti');
    expect(submitted(container.querySelector('form')!)).toEqual({ name: 'Siti' });
  });

  test('a hidden label still names the field', () => {
    render(() => <TextField label="Search products" hideLabel />);
    expect(screen.getByRole('textbox', { name: 'Search products' })).toBeInTheDocument();
  });

  test('TextArea for longer text', () => {
    render(() => <TextArea label="Order notes" name="notes" />);
    expect(screen.getByRole('textbox', { name: 'Order notes' }).tagName).toBe('TEXTAREA');
  });
});
