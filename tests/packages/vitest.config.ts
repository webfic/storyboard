import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';

const workspaceRoot: string = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      vscode: path.join(workspaceRoot, 'stubs/vscode.ts'),
      ...aliasesFromTsconfig(path.join(workspaceRoot, 'tsconfig.json')),
    },
  },
  test: { include: ['unit/**/*.spec.ts'], environment: 'node' },
});
