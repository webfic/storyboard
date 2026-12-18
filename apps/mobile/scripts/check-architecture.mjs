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

// Two threads, three folders. The worker holds the engine; the page draws the shared screens and
// never reaches into the worker; both read the message shapes they exchange from shared.
const ALLOWED_IMPORTS = {
  ui: ['ui', 'shared'],
  worker: ['worker', 'shared'],
  shared: ['shared'],
};

runArchitectureCheck('Mobile', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [
    refuseEnginePackages('Mobile', { canImportRpcContract: true, canImportScreens: true }),
    requireAliasForSourceImport(SOURCE_ROOT, '@/'),
  ],
  aliases: { '@/': '@/' },
});
