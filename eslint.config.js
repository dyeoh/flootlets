import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
// The Solid 2 rule set: it flags the Solid 1 APIs that are gone and the
// reactivity mistakes Solid 2 only reports at runtime, in dev.
import solidV2 from 'eslint-plugin-solid/configs/v2';

export default [
  { ignores: ['dist/**', 'docs/dist/**', 'docs/.astro/**', 'node_modules/**'] },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { ...solidV2.plugins, '@typescript-eslint': tsPlugin },
    // Tells the version-aware rules to apply Solid 2 semantics.
    settings: solidV2.settings,
    rules: {
      ...solidV2.rules,
      // TypeScript already reports unknown components; this adds the auto-import hint.
      'solid/jsx-no-undef': ['error', { typescriptEnabled: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Tests read signals in assertions on purpose, outside any reactive scope.
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'solid/reactivity': 'off' },
  },
];
