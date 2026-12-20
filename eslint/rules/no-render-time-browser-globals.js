// @ts-check
/**
 * `flootlets/no-render-time-browser-globals`: no browser-only globals
 * (`window`, `document`, `matchMedia`…) where they run during rendering.
 *
 * Why: components render on the server first (Astro, Solid SSR), where those
 * globals don't exist. Read at module top level or in a component's body,
 * they crash the server render; read in a memo or a signal's initial value,
 * they make the server's HTML differ from the browser's first render, and
 * hydration breaks. They belong where only the browser runs code: event
 * handlers, `onSettled`, effects, and functions those call.
 *
 * Reported:
 * - at module top level, outside any function;
 * - directly in a component's body (a PascalCase function), including its JSX;
 * - inside a function passed to a render-time primitive (`createMemo`,
 *   `createSignal`, `createStore`, `createProjection`), which runs on the server.
 *
 * Not reported: `typeof window` (safe anywhere, the usual guard), type
 * positions, and names declared locally. A plain helper function declared at
 * module level is not followed into its callers, so a helper called during
 * render can still slip through; keep those reads in the places listed above.
 *
 * Options: `{ globals: string[] }`, the names to check.
 *
 * @example
 * ```tsx
 * // ✗ runs on the server
 * const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
 * // ✓ runs only in the browser, after the first render
 * onSettled(() => {
 *   setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches);
 * });
 * ```
 */

/** Primitives whose function argument runs while rendering, on the server too. */
const RENDER_TIME = new Set(['createMemo', 'createSignal', 'createStore', 'createProjection']);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow browser-only globals where they run during server rendering',
    },
    schema: [
      {
        type: 'object',
        properties: { globals: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      moduleScope:
        "'{{name}}' doesn't exist during server rendering; read it in onSettled, an effect or an event handler.",
      componentBody:
        "'{{name}}' in {{component}}'s body runs during server rendering; read it in onSettled, an effect or an event handler.",
      renderTime:
        "'{{name}}' in {{callee}}() runs during server rendering, so the server and browser renders differ; read it in onSettled and store it in a signal.",
    },
  },
  create(context) {
    /** @type {Set<string>} */
    const names = new Set(context.options[0]?.globals ?? []);
    const sourceCode = context.sourceCode;

    /**
     * Where a reference runs, judged by the functions around it.
     * @param {any} node
     * @returns {{ messageId: string, data: Record<string, string> } | undefined}
     */
    const classify = (node) => {
      /** @type {any} */
      let current = node.parent;
      while (current) {
        if (
          current.type === 'FunctionDeclaration' ||
          current.type === 'FunctionExpression' ||
          current.type === 'ArrowFunctionExpression'
        ) {
          const call = current.parent;
          if (
            call?.type === 'CallExpression' &&
            call.callee.type === 'Identifier' &&
            RENDER_TIME.has(call.callee.name) &&
            call.arguments.includes(current)
          ) {
            return { messageId: 'renderTime', data: { callee: call.callee.name } };
          }
          const name = functionName(current);
          if (name && /^[A-Z]/.test(name)) {
            return { messageId: 'componentBody', data: { component: name } };
          }
          // Any other function runs when something calls it: an event,
          // onSettled, an effect. Not followed further.
          return undefined;
        }
        current = current.parent;
      }
      return { messageId: 'moduleScope', data: {} };
    };

    /**
     * A function's name, from its declaration or the variable it is assigned to.
     * @param {any} fn
     * @returns {string | undefined}
     */
    const functionName = (fn) => {
      if (fn.id?.name) return fn.id.name;
      if (fn.parent?.type === 'VariableDeclarator' && fn.parent.id.type === 'Identifier') {
        return fn.parent.id.name;
      }
      return undefined;
    };

    return {
      'Program:exit'(program) {
        const globalScope = sourceCode.getScope(program);
        // Undeclared names end up in `through`; names configured as globals
        // (languageOptions.globals) are variables of the global scope.
        const references = [
          ...globalScope.through,
          ...[...names].flatMap((name) => globalScope.set.get(name)?.references ?? []),
        ];
        const seen = new Set();
        for (const reference of references) {
          const identifier = reference.identifier;
          if (seen.has(identifier)) continue;
          seen.add(identifier);
          if (!names.has(identifier.name)) continue;
          // typescript-eslint's scope manager also tracks type references.
          if (/** @type {any} */ (reference).isTypeReference) continue;
          const parent = /** @type {any} */ (identifier).parent;
          if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') continue;
          // `typeof document` in a type (`type D = typeof document.body`) never runs.
          let typePosition = parent;
          while (typePosition?.type === 'TSQualifiedName') typePosition = typePosition.parent;
          if (typePosition?.type === 'TSTypeQuery') continue;
          const problem = classify(identifier);
          if (problem) {
            context.report({
              node: identifier,
              messageId: problem.messageId,
              data: { name: identifier.name, ...problem.data },
            });
          }
        }
      },
    };
  },
};
