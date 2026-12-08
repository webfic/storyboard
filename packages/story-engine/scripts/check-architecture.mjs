import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

import {
  allowListRule,
  isWithin,
  requireAliasForSourceImport,
  runArchitectureCheck,
} from '../../../scripts/architecture/runner.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'src');
const APPLICATION_ROOT = path.join(SOURCE_ROOT, 'application');
const PERSISTENCE_PREFIX = '#engine/persistence/';

// Application declares the ports and persistence implements them; the composition root builds the
// persistence objects once and hands them in. A use case that names a bundle class or constructs a
// persistence class has started reaching past its ports again.
const BUNDLE_CLASSES = new Set([
  'WorkspaceScenes',
  'WorkspaceCards',
  'WorkspaceCaches',
  'ChapterSummaryLedger',
]);

function refusePersistenceObjectsInApplication(filePath, importPath, statement, report) {
  const isApplicationImportOfPersistence =
    isWithin(filePath, APPLICATION_ROOT) && importPath.startsWith(PERSISTENCE_PREFIX);

  if (!isApplicationImportOfPersistence || !ts.isImportDeclaration(statement)) {
    return;
  }

  const clause = statement.importClause;
  const bindings = clause?.namedBindings;

  if (!clause || !bindings || !ts.isNamedImports(bindings)) {
    return;
  }

  const text = fs.readFileSync(filePath, 'utf8');

  for (const element of bindings.elements) {
    const importedName = (element.propertyName ?? element.name).text;
    const localName = element.name.text;
    const isTypeOnly = clause.isTypeOnly || element.isTypeOnly;
    const isConstructed = new RegExp(`\\bnew\\s+${localName}\\s*[(<]`).test(text);

    if (BUNDLE_CLASSES.has(importedName)) {
      report(`Application names the persistence bundle ${importedName}; take its port`, filePath);
    } else if (!isTypeOnly && isConstructed) {
      report(`Application constructs the persistence ${localName}; inject it through a port`, filePath);
    }
  }
}

// What each layer may reach. `persistence` and `application` are deliberately absent: they are a
// mutually dependent pair — application declares the repository ports, persistence implements them
// — so there is no order to enforce between the two. Everything inward of them does have one.
const ALLOWED_IMPORTS = {
  pipeline: ['pipeline'],
  ports: ['ports'],
  ai: ['ai'],
};

runArchitectureCheck('Engine', SOURCE_ROOT, {
  rules: [allowListRule(ALLOWED_IMPORTS, SOURCE_ROOT)],
  importRules: [
    requireAliasForSourceImport(SOURCE_ROOT, '#engine/'),
    refusePersistenceObjectsInApplication,
  ],
  aliases: { '#engine/': '#engine/' },
});
