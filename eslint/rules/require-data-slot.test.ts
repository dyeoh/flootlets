import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, it } from 'vitest';

import rule from './require-data-slot.js';

// RuleTester declares its cases through whatever describe/it it is given.
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

tester.run('require-data-slot', rule, {
  valid: [
    // The root carries its slot.
    'export function Card(props) { return <div data-slot="card">{props.children}</div>; }',
    // Arrow components count as well.
    'const CardTitle = (props) => <h3 data-slot="card-title">{props.children}</h3>;',
    // Control flow renders nothing itself: its children and fallback are the roots.
    `function Hint(props) {
      return (
        <Show when={props.text} fallback={<span data-slot="hint-empty" />}>
          <p data-slot="hint">{props.text}</p>
        </Show>
      );
    }`,
    // So does a fragment, and a context provider.
    `function Root(props) {
      return (
        <CarouselContext value={props.api}>
          <section data-slot="carousel">{props.children}</section>
        </CarouselContext>
      );
    }`,
    // One of our own components: its root is checked where it is defined.
    `import { Badge } from '../Badge/Badge';
     export function StockBadge(props) { return <Badge variant="success">{props.label}</Badge>; }`,
    `function Region(props) { return <div data-slot="toaster" />; }
     export function Toaster(props) { return <Show when={props.open}><Region /></Show>; }`,
    // Nothing to put the attribute on.
    'function Slot(props) { return props.children; }',
    // Not a component: camelCase functions may return JSX fragments of a component.
    'function renderIcon() { return <svg />; }',
    // A nested function's return is not the component's root.
    `function List(props) {
      const item = (x) => <li>{x}</li>;
      return <ul data-slot="list">{props.items.map(item)}</ul>;
    }`,
  ],
  invalid: [
    {
      code: 'export function Card(props) { return <div class="rounded-xl">{props.children}</div>; }',
      errors: [{ messageId: 'missing', data: { component: 'Card', element: 'div' } }],
    },
    {
      // A spread may or may not carry one; the rule wants it where readers can see it.
      code: 'const Box = (props) => <div {...props} />;',
      errors: [{ messageId: 'missing' }],
    },
    {
      // Both branches of control flow are roots.
      code: `function Action(props) {
        return (
          <Show when={props.href} fallback={<button type="button" />}>
            <a data-slot="action" href={props.href} />
          </Show>
        );
      }`,
      errors: [{ messageId: 'missing', data: { component: 'Action', element: 'button' } }],
    },
    {
      // A package's component needs the attribute passed to it.
      code: `import { Select as KSelect } from '@kobalte/core/select';
        export function Select(props) { return <KSelect.Root options={props.options} />; }`,
      errors: [{ messageId: 'missing', data: { component: 'Select', element: 'KSelect.Root' } }],
    },
    {
      code: `function Pagination(props) {
        const Item = (p) => <li>{p.page}</li>;
        return <nav data-slot="pagination"><Item page={1} /></nav>;
      }`,
      errors: [{ messageId: 'missing', data: { component: 'Item', element: 'li' } }],
    },
  ],
});
