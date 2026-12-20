// @ts-check
/**
 * `flootlets/require-data-slot`: a component's root element carries a
 * `data-slot` attribute.
 *
 * Why: `data-slot` is how apps target a component's parts from CSS
 * (`[data-slot=card-title]`) and how tests find them, as in shadcn/ui v4. A
 * root without one can't be restyled without wrapping it, which is exactly
 * what flootlets promises never to require.
 *
 * A component is a PascalCase function (declaration or arrow) that returns
 * JSX. Its root is the element it returns:
 * - fragments, Solid's control flow (`<Show>` with its `fallback`, `<For>`…)
 *   and context providers (`<CarouselContext value={…}>`) are looked
 *   through, since they render nothing themselves;
 * - a component defined in the same file or imported from a relative path
 *   is accepted: it is one of ours, and this rule checks its root where it
 *   is defined (StockBadge renders a Badge, whose root has the slot);
 * - an intrinsic element (`<div>`) or a component from a package
 *   (`<KSelect.Root>`) needs the attribute itself.
 * Returning something other than JSX (`props.children`, `null`) is not
 * checked: there is no element to put the attribute on.
 *
 * @example
 * ```tsx
 * // ✗ the root has no data-slot
 * export function Card(props: CardProps) {
 *   return <div class="rounded-xl">{props.children}</div>;
 * }
 * // ✓
 * export function Card(props: CardProps) {
 *   return <div data-slot="card" class="rounded-xl">{props.children}</div>;
 * }
 * ```
 */

/** Components that render no element of their own, so their children are the root. */
const TRANSPARENT = new Set([
  'Show',
  'For',
  'Repeat',
  'Switch',
  'Match',
  'Errored',
  'Loading',
  'Reveal',
  'Portal',
]);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: "Require data-slot on a component's root element",
    },
    schema: [],
    messages: {
      missing:
        "{{component}}'s root <{{element}}> needs a data-slot, so apps can target it from CSS and tests can find it.",
    },
  },
  create(context) {
    /**
     * Components that are ours, so their own root is checked where they are
     * defined: declared in this file, or imported from a relative path.
     * @type {Set<string>}
     */
    const ours = new Set();

    /**
     * The name of a JSX element: `div`, `Show`, `KDialog.Root`.
     * @param {any} name
     * @returns {string}
     */
    const elementName = (name) =>
      name.type === 'JSXMemberExpression'
        ? `${elementName(name.object)}.${name.property.name}`
        : name.type === 'JSXNamespacedName'
          ? `${name.namespace.name}:${name.name.name}`
          : name.name;

    /**
     * Reports each root element without a data-slot attribute.
     * @param {string} component
     * @param {any} node
     */
    const checkRoot = (component, node) => {
      if (!node) return;
      if (node.type === 'JSXFragment') {
        for (const child of node.children) checkRoot(component, child);
        return;
      }
      if (node.type === 'JSXExpressionContainer') {
        // `{cond ? <a/> : <b/>}` or `{(item) => <li/>}` inside a fragment or
        // control flow: each branch is a root.
        checkRoot(component, node.expression);
        return;
      }
      if (node.type === 'ConditionalExpression') {
        checkRoot(component, node.consequent);
        checkRoot(component, node.alternate);
        return;
      }
      if (node.type === 'LogicalExpression') {
        checkRoot(component, node.right);
        return;
      }
      if (node.type === 'ArrowFunctionExpression') {
        checkRoot(component, node.body);
        return;
      }
      if (node.type !== 'JSXElement') return;
      const name = elementName(node.openingElement.name);
      if (TRANSPARENT.has(name) || /Context$/.test(name)) {
        for (const child of node.children) checkRoot(component, child);
        const fallback = node.openingElement.attributes.find(
          (/** @type {any} */ attribute) =>
            attribute.type === 'JSXAttribute' && attribute.name.name === 'fallback',
        );
        if (fallback?.value) checkRoot(component, fallback.value);
        return;
      }
      if (ours.has(name)) return;
      const hasSlot = node.openingElement.attributes.some(
        (/** @type {any} */ attribute) =>
          attribute.type === 'JSXAttribute' && attribute.name.name === 'data-slot',
      );
      if (!hasSlot) {
        context.report({
          node: node.openingElement,
          messageId: 'missing',
          data: { component, element: name },
        });
      }
    };

    /**
     * The JSX a function returns: its expression body, or its return statements'
     * arguments (not those of nested functions).
     * @param {any} fn
     * @returns {any[]}
     */
    const returned = (fn) => {
      if (fn.body.type !== 'BlockStatement') return [fn.body];
      /** @type {any[]} */
      const found = [];
      /** @param {any} node */
      const visit = (node) => {
        if (!node || typeof node.type !== 'string') return;
        if (node.type === 'ReturnStatement') {
          found.push(node.argument);
          return;
        }
        if (/Function/.test(node.type)) return;
        for (const key of Object.keys(node)) {
          if (key === 'parent') continue;
          const value = node[key];
          if (Array.isArray(value)) value.forEach(visit);
          else if (value && typeof value.type === 'string') visit(value);
        }
      };
      fn.body.body.forEach(visit);
      return found;
    };

    /**
     * @param {string | undefined} name
     * @param {any} fn
     */
    const check = (name, fn) => {
      if (!name || !/^[A-Z]/.test(name)) return;
      const roots = returned(fn).filter(
        (node) => node && (node.type === 'JSXElement' || node.type === 'JSXFragment'),
      );
      for (const root of roots) checkRoot(name, root);
    };

    /** @type {[string, any][]} */
    const components = [];

    return {
      ImportDeclaration(node) {
        if (typeof node.source.value !== 'string' || !node.source.value.startsWith('.')) return;
        for (const specifier of node.specifiers) ours.add(specifier.local.name);
      },
      FunctionDeclaration(node) {
        if (node.id) {
          ours.add(node.id.name);
          components.push([node.id.name, node]);
        }
      },
      VariableDeclarator(node) {
        const init = node.init;
        if (
          node.id.type === 'Identifier' &&
          init &&
          (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')
        ) {
          ours.add(node.id.name);
          components.push([node.id.name, init]);
        }
      },
      // Checked at the end, once every local component and import is known.
      'Program:exit'() {
        for (const [name, fn] of components) check(name, fn);
      },
    };
  },
};
