import { render } from '@solidjs/testing-library';
import { describe, expect, test } from 'vitest';

import { expectNoAxeViolations } from '../../test/axe';
import { Badge } from '../Badge/Badge';
import { Link } from '../Link/Link';
import { Skeleton } from '../Skeleton/Skeleton';
import { Spinner } from '../Spinner/Spinner';
import { Cluster, Grid, Stack } from './Layout';

describe('Layout', () => {
  test('gaps come from the spacing scale, and a gap class overrides them', () => {
    const { container } = render(() => (
      <>
        <Stack gap={6}>a</Stack>
        <Cluster>b</Cluster>
        <Grid minItemWidth="12rem">c</Grid>
        <Stack class="gap-8">d</Stack>
      </>
    ));
    const [stack, cluster, grid, custom] = Array.from(container.children) as HTMLElement[];
    expect(stack!.style.getPropertyValue('--gap')).toBe('calc(var(--spacing) * 6)');
    expect(stack).toHaveClass('gap-(--gap)');
    expect(cluster!.style.getPropertyValue('--gap')).toBe('calc(var(--spacing) * 2)');
    expect(grid!.style.getPropertyValue('--min-item-width')).toBe('12rem');
    expect(custom).toHaveClass('gap-8');
    expect(custom).not.toHaveClass('gap-(--gap)');
  });
});

// One axe pass over the small components laid out together, as a page would
// use them; it lives with Layout because Stack and Cluster are what compose them.
test('basics have no accessibility violations', async () => {
  const { container } = render(() => (
    <Stack>
      <Cluster>
        <Badge>New</Badge>
        <Badge variant="success">In stock</Badge>
      </Cluster>
      <Link href="/about">About</Link>
      <Spinner />
      <Skeleton />
    </Stack>
  ));
  await expectNoAxeViolations(container);
});
