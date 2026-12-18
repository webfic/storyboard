import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';

const workspaceRoot: string = path.dirname(fileURLToPath(import.meta.url));
const oneGenerationRunMs: number = 7_200_000;

export default defineConfig({
  resolve: {
    alias: aliasesFromTsconfig(path.join(workspaceRoot, 'tsconfig.json')),
  },
  test: {
    environment: 'node',
    include: ['harness/**/*.harness.ts'],
    testTimeout: oneGenerationRunMs,
    hookTimeout: oneGenerationRunMs,
    fileParallelism: false,
  },
});
