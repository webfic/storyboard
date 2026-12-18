import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { refuseEnginePackages, runArchitectureCheck } from '../../../scripts/architecture/runner.mjs';

const WORKSPACE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The generation harness drives the engine the way an app does, so it imports only what an app
// may; the tests beside it reach into the packages they test and are not checked here.
runArchitectureCheck('Generation harness', path.join(WORKSPACE_ROOT, 'harness'), {
  importRules: [refuseEnginePackages('Generation harness', { canImportScreens: true })],
});
