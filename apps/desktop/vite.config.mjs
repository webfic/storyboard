import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';

const packageRoot = path.dirname(fileURLToPath(import.meta.url));

// The window loads its page from disk, so asset paths stay relative to the page.
export default defineConfig({
  root: path.join(packageRoot, 'src/renderer'),
  base: './',
  resolve: {
    alias: aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.renderer.json')),
  },
  plugins: [react()],
  css: {
    postcss: path.join(packageRoot, 'postcss.config.cjs'),
  },
  build: {
    outDir: path.join(packageRoot, 'dist/renderer'),
    emptyOutDir: true,
  },
});
