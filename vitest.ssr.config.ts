import solid from '@solidjs/vite-plugin';
import { defineProject } from 'vitest/config';

// Components rendered to HTML on the server, the way Astro does it. With
// `environment: 'node'` the plugin compiles JSX for the server and resolves
// solid-js and @solidjs/web to their server builds; `hydratable` adds the
// hydration keys Astro's islands get.
export default defineProject({
  plugins: [solid({ ssr: true, solid: { hydratable: true } })],
  test: {
    name: 'ssr',
    environment: 'node',
    include: ['tests/**/*.ssr.test.tsx'],
    // Kobalte and the solid-primitives it is built on must go through Vite
    // too. Left to Node, they load a second copy of solid-js, and the HTML
    // gets hydration keys that no browser render would look for. (Astro does
    // the same for every package with a solid-js peer dependency.)
    server: { deps: { inline: [/@kobalte\//, /@solid-primitives\//] } },
  },
});
