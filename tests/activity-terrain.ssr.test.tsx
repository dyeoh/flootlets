// ActivityTerrain on the server: the card, total, toggle, legend, an empty
// canvas and the data table are all in the HTML, so the numbers are there
// before (or without) any JavaScript. Nothing that needs a browser may run.
import { renderToString } from '@solidjs/web';
import { expect, test } from 'vitest';

import { ActivityTerrain } from '../src';

const data = Array.from({ length: 14 }, (_, i) => i + 1);

test('ActivityTerrain renders its card and data table on the server', () => {
  const html = renderToString(() => (
    <ActivityTerrain data={data} endDate="2026-03-08" locale="en-GB" title="Orders" />
  ));
  expect(html).toContain('data-slot="activity-terrain"');
  expect(html).toContain('Orders');
  expect(html).toContain('105 orders in the last 2 weeks');
  // The view the entrance will end on is already what the buttons say, so
  // hydration finds the same markup.
  expect(html).toMatch(/aria-pressed="false"[^>]*>Flat/);
  expect(html).toMatch(/aria-pressed="true"[^>]*>Terrain/);
  expect(html).toContain('data-view="terrain"');
  expect(html).toMatch(/<canvas[^>]*role="application"[^>]*aria-label="Orders chart"/);
  expect(html).toContain('Less');
  expect(html).toContain('More');
  expect(html.match(/bg-primary/g)!.length).toBeGreaterThanOrEqual(4);
  expect(html).toContain('<caption>Orders, orders per day</caption>');
  expect(html).toContain('23 Feb 2026');
  expect(html).toContain('Sunday');
  expect(html.match(/<td/g)).toHaveLength(14);
});

test('ActivityTerrain renders flat, and with no data, on the server', () => {
  const html = renderToString(() => (
    <>
      <ActivityTerrain data={data} endDate="2026-03-08" defaultFlat />
      <ActivityTerrain data={[]} flat={false} unit={{ one: 'sale', other: 'sales' }} />
    </>
  ));
  expect(html).toContain('data-view="flat"');
  expect(html).toMatch(/aria-pressed="true"[^>]*>Flat/);
  expect(html).toContain('0 sales in the last 1 week');
});
