import solid from '@solidjs/vite-plugin';
import { defineConfig } from 'vite';

// Dependencies are never bundled: apps provide their own single copy.
const external = [
  /^solid-js(\/.*)?$/,
  /^@solidjs\/web(\/.*)?$/,
  /^@kobalte\/core(\/.*)?$/,
  'class-variance-authority',
  'clsx',
  'tailwind-merge',
];

export default defineConfig({
  plugins: [solid()],
  build: {
    // tsc has already written dist/source and dist/types.
    emptyOutDir: false,
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'browser/index.js',
    },
    rolldownOptions: { external },
    sourcemap: true,
  },
});
