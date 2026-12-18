import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';

const packageRoot: string = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      ...aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.worker.json')),
      ...aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.json')),
    },
  },
  define: { storyboardMobileVersion: JSON.stringify('test'), storyboardKeepsOfflineShell: 'false' },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
