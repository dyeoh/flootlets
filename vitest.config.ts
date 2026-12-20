import { defineConfig } from 'vitest/config';

// Test projects, each with its own config so their Solid compiler settings
// never mix: browser-compiled components vs server-rendered HTML. The local
// lint rules run in plain Node, with no Solid compiler at all.
export default defineConfig({
  test: {
    projects: [
      './vitest.dom.config.ts',
      './vitest.ssr.config.ts',
      { test: { name: 'eslint', environment: 'node', include: ['eslint/**/*.test.ts'] } },
    ],
  },
});
