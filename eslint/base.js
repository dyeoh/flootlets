// @ts-check
/**
 * The shared ESLint standard for flootlets and the apps built on it (the
 * admin SPA and the Astro storefront). One flat config, so a rule means the
 * same thing in every repo; the options cover what differs between them:
 * where components and helpers live, whether type information is available,
 * and the Tailwind entry point.
 *
 * Most rules here replace a line of AGENTS.md that asked people to remember
 * something. Each block says why it is on; rules left off say why too, so
 * nobody turns them back on without knowing what they cost.
 *
 * @example
 * ```js
 * // eslint.config.js
 * import { flootletsEslint } from './eslint/base.js';
 *
 * export default flootletsEslint({
 *   tsconfigRootDir: import.meta.dirname,
 *   tailwind: { entryPoint: 'src/styles/app.css' },
 *   ignores: ['src/generated/**'],
 * });
 * ```
 */
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import tailwind from 'eslint-plugin-better-tailwindcss';
import checkFile from 'eslint-plugin-check-file';
import { createNodeResolver, importX } from 'eslint-plugin-import-x';
import jsdoc from 'eslint-plugin-jsdoc';
import a11y from 'eslint-plugin-jsx-a11y-x';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import solidV2 from 'eslint-plugin-solid/configs/v2';
import tsdoc from 'eslint-plugin-tsdoc';
import tseslint from 'typescript-eslint';

import noRenderTimeBrowserGlobals from './rules/no-render-time-browser-globals.js';
import requireDataSlot from './rules/require-data-slot.js';

/** The local rules, as a plugin, so they are namespaced like any other. */
export const flootletsPlugin = {
  meta: { name: 'flootlets' },
  rules: {
    'no-render-time-browser-globals': noRenderTimeBrowserGlobals,
    'require-data-slot': requireDataSlot,
  },
};

/**
 * @typedef {object} Paths
 * @property {string} [components] Folder of component folders (`<Name>/<Name>.tsx`).
 * @property {string} [lib] Folder of pure helpers, which must never import components.
 * @property {string} [source] Folder of shipped code, where `console.log` is banned.
 * @property {string[]} [tests] Globs of test files and test helpers.
 * @property {string[]} [tooling] Globs of code that never ships (scripts, configs,
 *   the docs site), which may import devDependencies as tests do.
 * @property {string[]} [kebabCase] Globs of further files named in kebab-case
 *   (scripts, suites), beside everything in `source` outside `components`.
 * @property {string[]} [untyped] Globs linted without type information (files outside every tsconfig).
 */

/**
 * @typedef {object} Options
 * @property {string} [tsconfigRootDir] Directory the tsconfig lookup starts from;
 *   required unless `typeAware` is false. Usually `import.meta.dirname`.
 * @property {boolean} [typeAware] Run the rules that need type information
 *   (floating promises, exhaustive switches). Default true; turn it off only
 *   where there is no tsconfig, since these catch real bugs.
 * @property {string[]} [ignores] Extra globs to skip, beside build output.
 * @property {Paths} [paths] Where things live, if not where flootlets keeps them.
 * @property {false | { entryPoint: string }} [tailwind] The CSS file that imports
 *   Tailwind and the theme, so unknown classes can be reported; false to skip
 *   the Tailwind rules.
 * @property {Record<string, string>} [a11yComponents] Components that render a
 *   known element (`{ Link: 'a' }`), so the accessibility rules check them too.
 */

/** @type {Required<Paths>} */
const DEFAULT_PATHS = {
  components: 'src/components',
  lib: 'src/lib',
  source: 'src',
  tests: ['**/*.test.{ts,tsx}', 'src/test/**', 'tests/**'],
  tooling: ['scripts/**', 'eslint/**', 'docs/**', '*.config.{js,mjs,ts}'],
  kebabCase: ['scripts/**/*.{ts,js,mjs}', 'tests/*.{ts,tsx}', 'eslint/**/*.js'],
  untyped: [],
};

/** A component file (`Button.tsx`) or a helper's test (`field.test.tsx`). */
const PASCAL_OR_KEBAB = '@(*([A-Z]*([a-z0-9]))|+([a-z])*([a-z0-9])*(-+([a-z0-9])))';

/**
 * Browser APIs that don't exist during server rendering. Using one while
 * rendering crashes the server render or makes it disagree with the
 * browser's, so they belong in onSettled, effects and event handlers.
 */
const BROWSER_GLOBALS = [
  'window',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'matchMedia',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'innerWidth',
  'innerHeight',
  'ResizeObserver',
  'IntersectionObserver',
  'MutationObserver',
];

/**
 * Raw colours: Tailwind's palette (`bg-red-500`), `black`/`white`, and
 * arbitrary colour values (`text-[#fff]`, `bg-[rgb(…)]`). Colours come only
 * from theme variables (`bg-primary`), so that a theme can restyle everything.
 * Matched against the utility after its variants (`hover:`, `dark:`).
 */
const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const COLOUR_UTILITIES =
  'bg|text|border(?:-[trblxy])?|outline|ring|ring-offset|fill|stroke|from|via|to|decoration|divide|accent|caret|placeholder|shadow|inset-shadow|inset-ring|drop-shadow';
const RAW_COLOURS = [
  {
    pattern: `^(?:.*:)?!?(?:${COLOUR_UTILITIES})-(?:(?:${PALETTE})-\\d{2,3}|black|white)(?:/\\S+)?$`,
    message:
      'Colours come from theme variables (bg-primary, text-muted-foreground), not the palette.',
  },
  {
    pattern: `^(?:.*:)?!?(?:${COLOUR_UTILITIES})-\\[(?:#|rgb|hsl|oklch|oklab|lab|lch|hwb|color\\()`,
    message:
      'Colours come from theme variables, not arbitrary values; add a variable to the theme.',
  },
];

/**
 * The flootlets ESLint standard as a flat config.
 *
 * @param {Options} [options]
 * @returns {import('eslint').Linter.Config[]}
 */
export function flootletsEslint(options = {}) {
  const typeAware = options.typeAware ?? true;
  const paths = { ...DEFAULT_PATHS, ...options.paths };
  const tailwindOptions = options.tailwind ?? false;
  if (typeAware && !options.tsconfigRootDir) {
    throw new Error('flootletsEslint: pass tsconfigRootDir, or typeAware: false');
  }
  const ts = typeAware
    ? [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked]
    : [...tseslint.configs.strict, ...tseslint.configs.stylistic];
  const components = `${paths.components}/**/*.{ts,tsx}`;

  /** @type {import('eslint').Linter.Config[]} */
  const config = [
    {
      name: 'flootlets/ignores',
      ignores: ['**/dist/**', '**/.astro/**', '**/node_modules/**', ...(options.ignores ?? [])],
    },
    {
      name: 'flootlets/linter',
      // A disable comment that no longer suppresses anything hides nothing
      // but still tells readers a rule is broken there.
      linterOptions: { reportUnusedDisableDirectives: 'error' },
    },

    // TypeScript: strict, so `any`, needless assertions and ts-ignore
    // comments fail; type-aware, so a promise nobody awaits does too.
    ...ts.map((block) => ({ ...block, files: ['**/*.{ts,tsx,js,mjs}'] })),
    {
      name: 'flootlets/typescript',
      files: ['**/*.{ts,tsx,js,mjs}'],
      languageOptions: {
        parserOptions: {
          ecmaFeatures: { jsx: true },
          ...(typeAware ? { projectService: true, tsconfigRootDir: options.tsconfigRootDir } : {}),
        },
      },
      rules: {
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
        // Type-only imports are erased; marking them keeps side effects
        // (and the registry build's import scan) honest about what runs.
        '@typescript-eslint/consistent-type-imports': [
          'error',
          { fixStyle: 'inline-type-imports' },
        ],
        // interface vs type is a style choice the codebase already makes
        // case by case (props extend interfaces; unions need type).
        '@typescript-eslint/consistent-type-definitions': 'off',
        // With noUncheckedIndexedAccess every `grid[i]` is `T | undefined`;
        // `grid[i]!` after a bounds check is the honest way to say so, and
        // guards in per-frame loops would cost more than they catch.
        // no-unnecessary-type-assertion still removes the needless ones.
        '@typescript-eslint/no-non-null-assertion': 'off',
        // A no-op callback (`() => {}` as a cleanup or default handler) says
        // what it means; an empty method or function declaration is suspicious.
        '@typescript-eslint/no-empty-function': ['error', { allow: ['arrowFunctions'] }],
        ...(typeAware
          ? {
              '@typescript-eslint/switch-exhaustiveness-check': [
                'error',
                { considerDefaultExhaustiveForUnions: true },
              ],
              // `onClick={() => setOpen(false)}` is how Solid handlers read;
              // braces around every one would hide nothing and add noise.
              '@typescript-eslint/no-confusing-void-expression': [
                'error',
                { ignoreArrowShorthand: true },
              ],
              // `props.loading || props.disabled` on booleans means "either";
              // `??` would keep a false and change the meaning.
              '@typescript-eslint/prefer-nullish-coalescing': [
                'error',
                { ignorePrimitives: { boolean: true } },
              ],
              // Off: it reports the guards that keep old browsers, jsdom and
              // the server safe (`window.matchMedia?.(…)`, Safari's
              // addListener fallback, regex groups that didn't match),
              // because the DOM and library types promise more than those
              // runtimes deliver. None of its 14 reports here was a bug, and
              // its suggested fix is to delete the guard.
              '@typescript-eslint/no-unnecessary-condition': 'off',
              // Numbers and booleans in template strings are what we mean.
              '@typescript-eslint/restrict-template-expressions': [
                'error',
                { allowNumber: true, allowBoolean: true },
              ],
            }
          : {}),
      },
    },
    ...(typeAware
      ? [
          {
            ...tseslint.configs.disableTypeChecked,
            name: 'flootlets/untyped',
            files: ['**/*.{js,mjs,cjs}', ...paths.untyped],
          },
        ]
      : []),

    // Solid 2: the rule set flags Solid 1 APIs that are gone (including
    // solid-js/web, now @solidjs/web) and the reactivity mistakes Solid 2
    // only reports at runtime, in dev.
    {
      name: 'flootlets/solid',
      files: ['**/*.{ts,tsx}'],
      plugins: solidV2.plugins,
      settings: solidV2.settings,
      rules: {
        ...solidV2.rules,
        // TypeScript already reports unknown components; this adds the auto-import hint.
        'solid/jsx-no-undef': ['error', { typescriptEnabled: true }],
      },
    },

    // Accessibility of the JSX itself. The axe checks in the tests see the
    // rendered result; these catch it in the editor, before a test exists.
    {
      name: 'flootlets/a11y',
      files: ['**/*.tsx'],
      plugins: { 'jsx-a11y-x': a11y },
      settings: {
        'jsx-a11y-x': {
          // Solid writes the HTML attribute, `for`, not React's `htmlFor`.
          attributes: { for: ['for'] },
          components: options.a11yComponents ?? {},
        },
      },
      rules: {
        ...a11y.configs.strict.rules,
        // The plugin's strict set leaves this off. It reports nothing false
        // here, and an unlabelled control is among the commonest
        // accessibility bugs. Elements and roles that are labelled some
        // other way (an <input> by its <label>, a radiogroup by its items)
        // are skipped, as the plugin's own options suggest.
        'jsx-a11y-x/control-has-associated-label': [
          'error',
          {
            ignoreElements: ['audio', 'canvas', 'embed', 'input', 'textarea', 'tr', 'video'],
            ignoreRoles: [
              'grid',
              'listbox',
              'menu',
              'menubar',
              'radiogroup',
              'row',
              'tablist',
              'toolbar',
              'tree',
              'treegrid',
            ],
          },
        ],
        'jsx-a11y-x/anchor-ambiguous-text': 'error',
        'jsx-a11y-x/lang': 'error',
        'jsx-a11y-x/no-aria-hidden-on-focusable': 'error',
        // Left off: prefer-tag-over-role would replace the WAI-ARIA patterns
        // the components follow (role="group" for carousel slides,
        // role="status" for live messages) with elements that carry other
        // meaning (<fieldset>, <output>).
      },
    },

    // Imports: one order everywhere (autofixed), each module imported once,
    // no cycles, and shipped code imports only what package.json lists as a
    // dependency (a devDependency isn't installed for the apps that use it).
    {
      name: 'flootlets/imports',
      files: ['**/*.{ts,tsx,js,mjs}'],
      plugins: { 'simple-import-sort': simpleImportSort, 'import-x': importX },
      settings: {
        // import-x reads the files an import points at to follow cycles;
        // it needs to know they are TypeScript.
        'import-x/extensions': ['.ts', '.tsx', '.js', '.mjs'],
        'import-x/parsers': { '@typescript-eslint/parser': ['.ts', '.tsx'] },
        'import-x/resolver-next': [
          createNodeResolver({ extensions: ['.ts', '.tsx', '.js', '.mjs', '.d.ts'] }),
        ],
      },
      rules: {
        // A package in node_modules never imports back into the repo, so no
        // cycle runs through one. Following them anyway means parsing every
        // dependency's code: typescript.js alone (9 MB) took lint past Node's
        // default heap once a script imported the compiler.
        'import-x/no-cycle': ['error', { ignoreExternal: true }],
        'import-x/no-extraneous-dependencies': [
          'error',
          { devDependencies: [...paths.tests, ...paths.tooling] },
        ],
        'simple-import-sort/imports': 'error',
        'simple-import-sort/exports': 'error',
        'import-x/no-duplicates': ['error', { 'prefer-inline': true }],
        'import-x/no-self-import': 'error',
        'import-x/first': 'error',
        'import-x/newline-after-import': 'error',
      },
    },
    {
      name: 'flootlets/layering/lib',
      files: [`${paths.lib}/**/*.{ts,tsx}`],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: '(^|/)components(/|$)',
                message:
                  'Helpers stay pure: a helper that imports a component cannot be reused or tested without it.',
              },
            ],
          },
        ],
      },
    },
    {
      name: 'flootlets/layering/components',
      files: [components],
      ignores: paths.tests,
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: '(^|/)(docs|tests?)(/|$)',
                message:
                  'Shipped code never imports the docs site, test suites or test helpers: they are not in the package.',
              },
            ],
          },
        ],
        // A default export has no name of its own, so the package entry,
        // the registry and an editor's auto-import would each name it.
        'import-x/no-default-export': 'error',
      },
    },

    // Names: component files and folders in PascalCase, everything else in
    // kebab-case, so a path can be guessed. Where files go is the structure
    // test's job (tests/structure.test.ts); this only checks how they're spelt.
    {
      name: 'flootlets/naming',
      files: ['**/*.{ts,tsx,js,mjs}'],
      plugins: { 'check-file': checkFile },
      rules: {
        'check-file/filename-naming-convention': [
          'error',
          {
            [`${paths.components}/*/*.tsx`]: PASCAL_OR_KEBAB,
            [`${paths.components}/*/*.ts`]: 'KEBAB_CASE',
            [`${paths.source}/!(components)/**/*.{ts,tsx}`]: 'KEBAB_CASE',
            [`${paths.source}/*.{ts,tsx}`]: 'KEBAB_CASE',
            ...Object.fromEntries(paths.kebabCase.map((glob) => [glob, 'KEBAB_CASE'])),
          },
          // `Button.test.tsx` is judged as `Button`, `vitest.dom.config.ts` as `vitest`.
          { ignoreMiddleExtensions: true },
        ],
        'check-file/folder-naming-convention': [
          'error',
          {
            [`${paths.components}/*/`]: 'PASCAL_CASE',
            [`${paths.source}/!(components)/**/`]: 'KEBAB_CASE',
          },
        ],
      },
    },

    // Local rules: what is specific to how flootlets components are built.
    {
      name: 'flootlets/components',
      files: [`${paths.components}/**/*.tsx`],
      ignores: paths.tests,
      plugins: { flootlets: flootletsPlugin },
      rules: { 'flootlets/require-data-slot': 'error' },
    },
    {
      name: 'flootlets/ssr',
      files: [`${paths.components}/**/*.{ts,tsx}`, `${paths.lib}/**/*.{ts,tsx}`],
      ignores: paths.tests,
      plugins: { flootlets: flootletsPlugin },
      rules: {
        'flootlets/no-render-time-browser-globals': ['error', { globals: BROWSER_GLOBALS }],
      },
    },

    // Documentation: every export says how to use it, in TSDoc syntax that
    // editors and API extractors read.
    {
      name: 'flootlets/docs',
      files: [`${paths.source}/**/*.{ts,tsx}`],
      ignores: paths.tests,
      plugins: { jsdoc, tsdoc },
      settings: { jsdoc: { mode: 'typescript' } },
      rules: {
        'tsdoc/syntax': 'error',
        'jsdoc/require-jsdoc': [
          'error',
          {
            publicOnly: true,
            require: { FunctionDeclaration: true, ClassDeclaration: true },
            contexts: [
              'ExportNamedDeclaration > VariableDeclaration',
              'ExportNamedDeclaration > TSInterfaceDeclaration',
              'ExportNamedDeclaration > TSTypeAliasDeclaration',
              // Each prop of an exported *Props interface: the docs page and
              // the editor tooltip are where people learn what a prop does.
              'ExportNamedDeclaration > TSInterfaceDeclaration[id.name=/Props$/] TSPropertySignature',
            ],
          },
        ],
        'jsdoc/require-description': ['error', { contexts: ['any'] }],
        // A doc that repeats the name ("The label." on `label`) says nothing.
        'jsdoc/informative-docs': 'error',
        'jsdoc/no-types': 'error',
        'jsdoc/check-param-names': 'error',
        'jsdoc/check-alignment': 'error',
        'jsdoc/no-blank-blocks': 'error',
      },
    },

    // Comments that switch rules off must say why, and stay as narrow as
    // the problem.
    comments.recommended,
    {
      name: 'flootlets/eslint-comments',
      rules: {
        '@eslint-community/eslint-comments/require-description': 'error',
        '@eslint-community/eslint-comments/no-unused-disable': 'off', // reportUnusedDisableDirectives does this
      },
    },

    // Shipped code reports through its UI, not the console.
    {
      name: 'flootlets/console',
      files: [`${paths.source}/**/*.{ts,tsx}`],
      ignores: paths.tests,
      rules: { 'no-console': ['error', { allow: ['warn', 'error'] }] },
    },

    // Tests: nothing focused or skipped gets committed, since either one
    // quietly stops the rest of the suite from guarding anything.
    {
      name: 'flootlets/tests',
      files: paths.tests,
      rules: {
        'no-restricted-properties': [
          'error',
          ...['describe', 'it', 'test'].flatMap((object) =>
            ['only', 'skip'].map((property) => ({
              object,
              property,
              message: `${object}.${property} stops the rest of the suite guarding anything; remove it before committing.`,
            })),
          ),
        ],
        // Tests read signals in assertions on purpose, outside any reactive scope.
        'solid/reactivity': 'off',
        // Stubs for what jsdom lacks (ResizeObserver's observe()) are
        // empty on purpose.
        '@typescript-eslint/no-empty-function': 'off',
      },
    },
  ];

  if (tailwindOptions) {
    config.push({
      name: 'flootlets/tailwind',
      files: ['**/*.{ts,tsx}'],
      // Tests name classes to assert on them, not to style anything: a
      // made-up class (`mine`) or an order that reads well in the assertion
      // is what they need.
      ignores: paths.tests,
      plugins: { 'better-tailwindcss': tailwind },
      settings: {
        'better-tailwindcss': {
          entryPoint: tailwindOptions.entryPoint,
          // Class strings also live in `*Class` constants and helpers
          // (closeButtonClass, labelClass()); cva and cn() are covered by default.
          selectors: {
            extends: [{ kind: 'variable', name: 'Class$', match: [{ type: 'strings' }] }],
          },
        },
      },
      rules: {
        'better-tailwindcss/enforce-consistent-class-order': 'error',
        'better-tailwindcss/no-duplicate-classes': 'error',
        'better-tailwindcss/no-unnecessary-whitespace': 'error',
        'better-tailwindcss/no-deprecated-classes': 'error',
        'better-tailwindcss/no-conflicting-classes': 'error',
        'better-tailwindcss/no-unknown-classes': 'error',
        'better-tailwindcss/no-restricted-classes': ['error', { restrict: RAW_COLOURS }],
      },
    });
  }

  return config;
}
