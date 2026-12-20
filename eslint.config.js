// The lint rules for flootlets: the shared standard in eslint/base.js, with
// this repo's paths. Apps use the same base with their own.
import { flootletsEslint } from './eslint/base.js';

export default [
  ...flootletsEslint({
    tsconfigRootDir: import.meta.dirname,
    tailwind: { entryPoint: 'eslint/tailwind.css' },
    a11yComponents: { Link: 'a' },
    paths: {
      // The smoke app imports files the registry install creates, so it only
      // has types after `bun run registry:smoke` has run.
      untyped: ['tests/registry-smoke/**'],
    },
  }),
  {
    // Rolled out one family per commit: each of the following commits fixes
    // what a rule reports and deletes its line here. Nothing may be added.
    name: 'flootlets/rollout',
    rules: {
      'simple-import-sort/imports': 'off',
      'simple-import-sort/exports': 'off',
      '@typescript-eslint/prefer-regexp-exec': 'off',
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      '@typescript-eslint/no-misused-spread': 'off',
      '@typescript-eslint/prefer-optional-chain': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/prefer-includes': 'off',
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/no-confusing-non-null-assertion': 'off',
      '@typescript-eslint/no-deprecated': 'off',
      'flootlets/require-data-slot': 'off',
      'jsx-a11y-x/no-interactive-element-to-noninteractive-role': 'off',
      'jsx-a11y-x/no-noninteractive-tabindex': 'off',
      'better-tailwindcss/enforce-consistent-class-order': 'off',
      'better-tailwindcss/no-restricted-classes': 'off',
      'tsdoc/syntax': 'off',
      'jsdoc/require-jsdoc': 'off',
    },
  },
];
