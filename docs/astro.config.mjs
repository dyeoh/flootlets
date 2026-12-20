// @ts-check
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import solid from '@astrojs/solid-js';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

import { componentSidebar } from './sidebar.mjs';

const repo = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

// In `astro dev`, import the library's source, so edits show up live. In a
// production build, import what the package ships (dist/), so every docs build
// proves Astro can compile and server-render the published components.
const dev = process.argv.includes('dev');
const library = dev
  ? { entry: repo('src/index.ts'), theme: repo('src/styles/theme.css') }
  : { entry: repo('dist/source/index.js'), theme: repo('dist/theme.css') };

export default defineConfig({
  site: 'https://dyeoh.github.io',
  base: '/flootlets',
  // Starlight forced `where` until 0.43. Keeping it means scoped styles keep
  // zero specificity, so the theme and Tailwind utilities on examples win as
  // they always have; Astro's default `attribute` would need a visual review.
  scopedStyleStrategy: 'where',
  integrations: [
    starlight({
      title: 'flootlets',
      description:
        'Accessible, themeable SolidJS components for Astro, Solid SSR and static sites.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/dyeoh/flootlets' }],
      editLink: { baseUrl: 'https://github.com/dyeoh/flootlets/edit/main/docs/' },
      customCss: ['./src/styles/tailwind.css', './src/styles/docs.css'],
      components: { Footer: './src/components/Footer.astro' },
      sidebar: [
        {
          label: 'Start here',
          items: [
            { label: 'Getting started', slug: 'index' },
            { label: 'Installation', slug: 'installation' },
            { label: 'Theming', slug: 'theming' },
            { label: 'Theme variables', slug: 'tokens' },
            { label: 'Accessibility', slug: 'accessibility' },
          ],
        },
        // Grouped by each component's category in registry.json; see sidebar.mjs.
        ...componentSidebar(JSON.parse(readFileSync(repo('registry.json'), 'utf8'))),
      ],
    }),
    solid(),
  ],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: [
        { find: /^flootlets$/, replacement: library.entry },
        { find: /^flootlets\/theme\.css$/, replacement: library.theme },
      ],
    },
  },
});
