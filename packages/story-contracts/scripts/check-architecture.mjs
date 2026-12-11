import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowListRule,
  requireAliasForSourceImport,
  runArchitectureCheck,
} from '../../../scripts/architecture/runner.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'src');

// The AI contracts come first, and the records the engine hands between modules may speak of them.
const ALLOWED_IMPORTS = {
  contracts: ['contracts'],
  records: ['records', 'contracts'],
};

runArchitectureCheck('Contracts', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [requireAliasForSourceImport(SOURCE_ROOT, '#contracts/')],
  aliases: { '#contracts/': '#contracts/' },
});
