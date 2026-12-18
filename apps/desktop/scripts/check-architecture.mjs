import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowListRule,
  refuseEnginePackages,
  requireAliasForSourceImport,
  runArchitectureCheck,
} from '../../../scripts/architecture/runner.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'src');

// Three processes, three folders. The main process may read the channel names the preload script
// declares; the preload script stands alone; the window draws the shared screens and never reaches
// into the main process, which holds the engine.
const ALLOWED_IMPORTS = {
  main: ['main', 'preload'],
  preload: ['preload'],
  renderer: ['renderer'],
};

runArchitectureCheck('Desktop', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [
    refuseEnginePackages('Desktop', { canImportRpcContract: true, canImportScreens: true }),
    requireAliasForSourceImport(SOURCE_ROOT, '@/'),
  ],
  aliases: { '@/': '@/' },
});
