import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowListRule,
  requireAliasForSourceImport,
  runArchitectureCheck,
} from '../../../scripts/architecture/runner.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'src');

// The element vocabulary knows nothing else, and the file format speaks in element terms.
const ALLOWED_IMPORTS = {
  element: ['element'],
  format: ['format', 'element'],
};

runArchitectureCheck('Format', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [requireAliasForSourceImport(SOURCE_ROOT, '#format/')],
  aliases: { '#format/': '#format/' },
});
