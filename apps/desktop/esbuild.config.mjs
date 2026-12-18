import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as esbuild from 'esbuild';

import { aliasesFromTsconfig } from '../../scripts/aliases.mjs';
import { copySqliteWasm } from '../../scripts/sqliteWasm.mjs';

const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const outDirectory = path.join(packageRoot, 'dist');

// Electron's main process and the preload script run on Node and load as CommonJS. The preload is
// sandboxed, so it gets everything it imports inlined and only `electron` stays outside.
await esbuild.build({
  bundle: true,
  entryPoints: {
    main: path.join(packageRoot, 'src/main/main.ts'),
    preload: path.join(packageRoot, 'src/preload/preload.ts'),
  },
  external: ['electron'],
  format: 'cjs',
  logLevel: 'info',
  outdir: outDirectory,
  outExtension: { '.js': '.cjs' },
  platform: 'node',
  sourcemap: true,
  target: 'node22',
  alias: aliasesFromTsconfig(path.join(packageRoot, 'tsconfig.json')),
});

copySqliteWasm(outDirectory);
