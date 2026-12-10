import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowListRule,
  requireAliasForSourceImport,
  runArchitectureCheck,
} from '../../../scripts/architecture/runner.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'src');

// One folder per origin, each reaching only inward: the element vocabulary knows nothing else, the
// file format speaks in element terms, the AI contracts in format terms, the records the engine
// hands around in those, and the policies and path rules sit on top. The storage contracts one
// module implements and another reads come after them, since a contract may speak of any of those.
// The extension-to-webview RPC contract is the outermost layer: it may describe any record, and no
// other layer reads it.
const ALLOWED_IMPORTS = {
  element: ['element'],
  format: ['format', 'element'],
  contracts: ['contracts', 'format', 'element'],
  records: ['records', 'contracts', 'format', 'element'],
  domain: ['domain', 'records', 'contracts', 'format', 'element'],
  paths: ['paths', 'domain', 'records', 'contracts', 'format', 'element'],
  ports: ['ports', 'paths', 'domain', 'records', 'contracts', 'format', 'element'],
  rpc: ['rpc', 'records', 'contracts', 'format', 'element'],
};

runArchitectureCheck('Model', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [requireAliasForSourceImport(SOURCE_ROOT, '#model/')],
  aliases: { '#model/': '#model/' },
});
