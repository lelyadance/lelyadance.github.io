import { defineConfig } from 'astro/config';

// Root-domain GitHub Pages deployment; existing public routes stay unchanged.
export default defineConfig({
  site: 'https://lelyadance.github.io',
  output: 'static',
  trailingSlash: 'always',
  publicDir: './public',
  build: { format: 'directory' },
});
