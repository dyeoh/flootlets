import { defineProject } from 'vitest/config';
import solid from '@solidjs/vite-plugin';

// Components in a simulated browser: rendering, interaction, axe checks.
// The plugin compiles JSX for the browser and makes sure solid-js is loaded
// once; it does not pick the environment, so jsdom is set here.
export default defineProject({
  plugins: [solid()],
  test: {
    name: 'dom',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
