import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowListRule,
  requireAliasForSourceImport,
  runArchitectureCheck,
} from '../../../scripts/architecture/runner.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'src');

// One folder per origin, each reaching only inward; the file format is story-format's and the AI
// contracts and records are story-contracts'. The policies come first and the path rules sit on
// them. The storage contracts one module implements and another reads come after them, since a
// contract may speak of any of those. The extension-to-webview RPC contract is the outermost
// layer, and no other layer reads it.
const ALLOWED_IMPORTS = {
  domain: ['domain'],
  paths: ['paths', 'domain'],
  ports: ['ports', 'paths', 'domain'],
  rpc: ['rpc'],
};

runArchitectureCheck('Model', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [requireAliasForSourceImport(SOURCE_ROOT, '#model/')],
  aliases: { '#model/': '#model/' },
});
