// Checks the parts of the public-surface report (scripts/api-report.ts) that
// read source text: theme variable names, data-slot names, and the union
// sorting that keeps the report stable. The exports themselves are checked
// by `bun run api:check` against the committed report.
import { describe, expect, test } from 'vitest';

import { dataSlots, normaliseUnion, themeVariables } from '../scripts/api-report';

describe('themeVariables', () => {
  test('lists declared custom properties once each, not ones only used', () => {
    const css = `
      /* --commented: out; */
      :root { --primary: oklch(0.2 0 0); --ring: var(--primary); }
      .dark { --primary: white; }
      @theme inline { --color-primary: var(--primary); --animate-x: x 1s; }
      a { color: var(--used-only); }
    `;
    expect(themeVariables(css)).toEqual(['--animate-x', '--color-primary', '--primary', '--ring']);
  });
});

describe('dataSlots', () => {
  test('reads string-literal data-slot attributes and object keys', () => {
    const code = `
      const a = <div data-slot="card"><span data-slot={'card-title'} /></div>;
      const b = { 'data-slot': 'card-footer' };
      const c = <p class="has-[[data-slot=card]]:p-2" />;
    `;
    expect(dataSlots(code, 'Card.tsx')).toEqual(['card', 'card-title', 'card-footer']);
  });

  test('refuses a computed data-slot, which the report would miss', () => {
    expect(() => dataSlots('const a = <div data-slot={name} />;', 'Card.tsx')).toThrow(
      'Card.tsx:1: data-slot must be a string literal',
    );
  });
});

test('normaliseUnion sorts top-level union members and drops duplicates', () => {
  expect(normaliseUnion("'sm' | undefined | 'lg' | (() => 'b' | 'a') | 'sm'")).toBe(
    "'lg' | 'sm' | (() => 'b' | 'a') | undefined",
  );
});
