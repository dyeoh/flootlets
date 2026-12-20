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
      'tsdoc/syntax': 'off',
      'jsdoc/require-jsdoc': 'off',
    },
  },
];
