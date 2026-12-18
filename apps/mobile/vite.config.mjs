import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';

const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));

// The page and the engine worker resolve the same packages, so both tsconfigs feed one alias table.
const aliases = {
  ...aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.worker.json')),
  ...aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.json')),
};

// The phone opens the app from any path it was installed at, so asset paths stay relative. Only a
// built app keeps an offline shell; the dev server must not cache its changing modules.
export default defineConfig(({ command }) => ({
  root: packageRoot,
  base: './',
  resolve: { alias: aliases },
  define: {
    storyboardMobileVersion: JSON.stringify(version),
    storyboardKeepsOfflineShell: JSON.stringify(command === 'build'),
  },
  plugins: [react()],
  css: { postcss: path.join(packageRoot, 'postcss.config.cjs') },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
  build: {
    outDir: path.join(packageRoot, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
  },
}));
