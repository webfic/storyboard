import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';

const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const testTimeoutUnderFullSuiteLoadMs: number = 20_000;

export default defineConfig({
  resolve: {
    alias: aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.json')),
  },
  test: {
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    environment: 'node',
    testTimeout: testTimeoutUnderFullSuiteLoadMs,
  },
});
