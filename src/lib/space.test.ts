import { expect, test } from 'vitest';

import { space } from './space';

test('a step is a multiple of --spacing, as Tailwind computes gap-4', () => {
  expect(space(4)).toBe('calc(var(--spacing) * 4)');
  expect(space(0)).toBe('calc(var(--spacing) * 0)');
});
