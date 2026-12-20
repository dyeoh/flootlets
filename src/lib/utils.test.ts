import { describe, expect, test } from 'vitest';

import { cn } from './utils';

describe('cn', () => {
  test("the caller's class wins a Tailwind conflict, because it comes last", () => {
    expect(cn('px-4 bg-primary', 'bg-accent')).toBe('px-4 bg-accent');
  });

  test('drops falsy values, so conditions can be written inline', () => {
    const active = false;
    expect(cn('flex', active && 'bg-accent', undefined, null, 'gap-2')).toBe('flex gap-2');
  });
});
