import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

import {
  collectSourceFiles,
  getImportPath,
  parseSourceFile,
  requireAliasForSourceImport,
} from './runner.mjs';

// The rules here belong to the repository, not to one app: a package that imports `vscode` breaks
// the CLI just as much as the extension, and an owned literal may be repeated from any workspace. Each app's own `scripts/check-architecture.mjs` keeps only its own layer rules.

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PACKAGES_ROOT = path.join(REPO_ROOT, 'packages');
const SHARED_PACKAGES = [
  'story-app',
  'story-model',
  'story-ai',
  'story-settings',
  'story-bundles',
  'story-cache',
  'story-host',
  'story-host-node',
  'story-cards',
  'story-scenes',
  'story-planning',
  'story-memory',
  'story-drafts',
  'story-notes',
  'story-interviews',
  'story-manuscript',
  'story-studio',
  'story-workspace',
  'story-novel',
];
// Each package addresses its own files through a Node subpath import declared in its package.json.
// The prefix is private to the package: reaching for another one's would bind two packages through
// a path instead of through the entry point that is their actual contract.
const PACKAGE_INTERNAL_PREFIXES = {
  'story-app': '#app/',
  'story-model': '#model/',
  'story-ai': '#ai/',
  'story-settings': '#settings/',
  'story-bundles': '#bundles/',
  'story-cache': '#cache/',
  'story-host': '#host/',
  'story-host-node': '#host-node/',
  'story-cards': '#cards/',
  'story-scenes': '#scenes/',
  'story-planning': '#planning/',
  'story-memory': '#memory/',
  'story-drafts': '#drafts/',
  'story-notes': '#notes/',
  'story-interviews': '#interviews/',
  'story-manuscript': '#manuscript/',
  'story-studio': '#studio/',
  'story-workspace': '#workspace/',
  'story-novel': '#novel/',
};

// A package imports only the packages below it, so two packages never lean on each other. The
// first entry is the top. An upward import that a later change removes is listed until then.
const PACKAGE_ORDER = [
  'story-app',
  'story-novel',
  'story-workspace',
  'story-studio',
  'story-manuscript',
  'story-interviews',
  'story-notes',
  'story-drafts',
  'story-memory',
  'story-planning',
  'story-scenes',
  'story-cards',
  'story-ai',
  'story-settings',
  'story-bundles',
  'story-cache',
  'story-host-node',
  'story-host',
  'story-model',
];
const UPWARD_IMPORTS_TO_REMOVE = [];

// A module package knows only the base packages below it, never another module package: what two
// modules share is a contract in story-model, and a flow that needs two modules lives in story-app.
// story-novel and story-workspace count as modules until they move into story-app. The names a
// module still imports from another are listed in siblingImportsToRemove.json, which only shrinks.
const MODULE_PACKAGES = [
  'story-novel',
  'story-workspace',
  'story-studio',
  'story-manuscript',
  'story-interviews',
  'story-notes',
  'story-drafts',
  'story-memory',
  'story-planning',
  'story-scenes',
  'story-cards',
];
const SIBLING_IMPORTS_FILE = path.join(REPO_ROOT, 'scripts', 'architecture', 'siblingImportsToRemove.json');
const SIBLING_IMPORTS_TO_REMOVE = JSON.parse(fs.readFileSync(SIBLING_IMPORTS_FILE, 'utf8'));

function listImportedNames(statement) {
  if (ts.isImportDeclaration(statement)) {
    const clause = statement.importClause;
    if (!clause) {
      return ['*'];
    }
    const names = clause.name ? ['default'] : [];
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) {
      names.push('*');
    }
    if (bindings && ts.isNamedImports(bindings)) {
      names.push(...bindings.elements.map((element) => (element.propertyName ?? element.name).text));
    }
    return names;
  }

  if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
    return statement.exportClause.elements.map((element) => (element.propertyName ?? element.name).text);
  }
  return ['*'];
}

function checkSiblingImport(name, statement, importPath, relative, seenSiblingNames, failures) {
  const imported = packageNameOf(importPath);
  const isSiblingImport =
    imported !== null && imported !== name && MODULE_PACKAGES.includes(name) && MODULE_PACKAGES.includes(imported);

  if (!isSiblingImport) {
    return;
  }

  const listed = SIBLING_IMPORTS_TO_REMOVE[name]?.[imported] ?? [];
  for (const importedName of listImportedNames(statement)) {
    if (listed.includes(importedName)) {
      seenSiblingNames.add(`${name}:${imported}:${importedName}`);
    } else {
      failures.push(
        `${name} imports ${importedName} from the module ${imported}; a module imports only base packages (put the contract in story-model, or the flow in story-app): ${relative}`,
      );
    }
  }
}

function checkSiblingImportsStillExist(seenSiblingNames, failures) {
  for (const [name, byImported] of Object.entries(SIBLING_IMPORTS_TO_REMOVE)) {
    for (const [imported, names] of Object.entries(byImported)) {
      for (const importedName of names.filter((listedName) => !seenSiblingNames.has(`${name}:${imported}:${listedName}`))) {
        failures.push(
          `${name} no longer imports ${importedName} from ${imported}; remove it from siblingImportsToRemove.json`,
        );
      }
    }
  }
}

function countSiblingImportsToRemove() {
  return Object.values(SIBLING_IMPORTS_TO_REMOVE)
    .flatMap((byImported) => Object.values(byImported))
    .reduce((sum, names) => sum + names.length, 0);
}

function packageNameOf(importPath) {
  const match = /^@storyboard\/([^/]+)/.exec(importPath);
  return match ? match[1] : null;
}

function isListedUpwardImport(from, to) {
  return UPWARD_IMPORTS_TO_REMOVE.some((edge) => edge.from === from && edge.to === to);
}

function checkPackageIsOrdered(name, failures) {
  if (!PACKAGE_ORDER.includes(name)) {
    failures.push(`${name} is not in PACKAGE_ORDER`);
  }
}

function checkImportOrder(name, importPath, relative, seenUpwardImports, failures) {
  const imported = packageNameOf(importPath);

  if (!imported) {
    return;
  }

  if (imported === name) {
    failures.push(
      `${name} imports itself through its package name; import the defining module through ${PACKAGE_INTERNAL_PREFIXES[name]}: ${relative}`,
    );
    return;
  }

  if (isListedUpwardImport(name, imported)) {
    seenUpwardImports.add(`${name}->${imported}`);
    return;
  }

  const isImportedBelow = PACKAGE_ORDER.indexOf(imported) > PACKAGE_ORDER.indexOf(name);
  if (!isImportedBelow) {
    failures.push(`${name} imports ${imported}, which is not below it in PACKAGE_ORDER: ${relative}`);
  }
}

function checkUpwardImportsStillExist(seenUpwardImports, failures) {
  for (const { from, to } of UPWARD_IMPORTS_TO_REMOVE) {
    if (!seenUpwardImports.has(`${from}->${to}`)) {
      failures.push(`${from} no longer imports ${to}; remove the pair from UPWARD_IMPORTS_TO_REMOVE`);
    }
  }
}

// The package's entry files (its package.json `exports`) and every folder `index.ts` re-export
// whole layers, so an import of one from inside the package hides where a name is defined and
// slips past the package's own layer check. Inside a package an import names the defining module.
function listEntryModules(name) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(PACKAGES_ROOT, name, 'package.json'), 'utf8'),
  );
  return Object.values(manifest.exports ?? {})
    .map((target) => (typeof target === 'string' ? target : target.default))
    .filter((target) => typeof target === 'string')
    .map((target) => target.replace(/^\.\/src\//, '').replace(/\.ts$/, ''));
}

function isEntryOrBarrelImport(importPath, prefix, entryModules) {
  const subpath = importPath.slice(prefix.length);
  return entryModules.includes(subpath) || isBarrelModule(subpath);
}

function isBarrelModule(subpath) {
  return subpath === 'index' || subpath.endsWith('/index');
}

// An entry file or a folder barrel exists to gather barrels, and an import with no bindings (the
// provider registrations) names nothing whose home it could hide.
function isBarrelImportAllowed(statement, importerSubpath, entryModules) {
  const isImporterABarrel = entryModules.includes(importerSubpath) || isBarrelModule(importerSubpath);
  const isSideEffectImport = ts.isImportDeclaration(statement) && !statement.importClause;
  return isImporterABarrel || isSideEffectImport;
}

const summary = [];

function checkSharedPackages(failures) {
  const seenUpwardImports = new Set();
  const seenSiblingNames = new Set();

  for (const name of SHARED_PACKAGES) {
    checkPackageIsOrdered(name, failures);
    const packageRoot = path.join(PACKAGES_ROOT, name, 'src');

    if (!fs.existsSync(packageRoot)) {
      failures.push(`${name} package missing at ${packageRoot}`);
      continue;
    }

    const files = collectSourceFiles(packageRoot);
    const prefix = PACKAGE_INTERNAL_PREFIXES[name];
    const entryModules = listEntryModules(name);
    const requirePrefix = requireAliasForSourceImport(packageRoot, prefix);
    summary.push(`${files.length} ${name}`);

    for (const filePath of files) {
      const relative = path.relative(packageRoot, filePath).replaceAll(path.sep, '/');
      const importerSubpath = relative.replace(/\.tsx?$/, '');
      const text = fs.readFileSync(filePath, 'utf8');

      // An inline `import('vscode').Uri` is not an import statement, so the statement walk below
      // never sees it. It still makes the package need the editor's types.
      if (/\bimport\(\s*['"]vscode['"]\s*\)/.test(text)) {
        failures.push(`${name} references vscode types inline: ${relative}`);
      }

      for (const statement of parseSourceFile(filePath).statements) {
        const importPath = getImportPath(statement);

        if (!importPath) {
          continue;
        }

        if (importPath === 'vscode') {
          failures.push(`${name} imports vscode: ${relative}`);
        }

        checkImportOrder(name, importPath, relative, seenUpwardImports, failures);
        checkSiblingImport(name, statement, importPath, relative, seenSiblingNames, failures);

        if (importPath.startsWith('@/') || importPath.startsWith('@webview/')) {
          failures.push(`${name} imports an app module: ${relative} -> ${importPath}`);
        }

        if (importPath.startsWith('#') && !importPath.startsWith(prefix)) {
          failures.push(
            `${name} reaches into another package's internals: ${relative} -> ${importPath}`,
          );
        }

        requirePrefix(filePath, importPath, statement, (message, _from, target) => {
          const to = path.relative(packageRoot, target).replaceAll(path.sep, '/');
          failures.push(`${name} ${message}: ${relative} -> ${to}`);
        });

        if (
          importPath.startsWith(prefix) &&
          isEntryOrBarrelImport(importPath, prefix, entryModules) &&
          !isBarrelImportAllowed(statement, importerSubpath, entryModules)
        ) {
          failures.push(
            `${name} imports its own entry file or a folder barrel; import the defining module: ${relative} -> ${importPath}`,
          );
        }
      }
    }
  }

  checkUpwardImportsStillExist(seenUpwardImports, failures);
  checkSiblingImportsStillExist(seenSiblingNames, failures);
}

// 값 하나를 한 파일만 갖게 만들어 두어도, 다음 사람이 급할 때 리터럴을 다시 적으면 원래대로
// 돌아간다. 소유자가 정해진 문자열은 그 파일 밖에서 보이면 실패시킨다 — 테스트와 달리 이 검사는
// «아직 아무도 쓰지 않는 새 사본»도 잡는다.
const OWNED_LITERALS = [
  { literal: "'.storyboard/project.json'", owner: 'packages/story-model/src/format/paths.ts' },
  {
    literal: "'storyboard.settings.open'",
    owner: 'apps/vscode/src/contributionIds.ts',
    // SECURITY: 웹뷰가 부를 수 있는 명령 목록은 익스텐션을 import 할 수 없는 패키지에 있어야 해서
    // 이 id 는 그곳에도 적힌다. 둘이 어긋나는지는 manifest.spec 이 본다.
    alsoAllowed: ['packages/story-model/src/rpc/commands.ts'],
  },
  { literal: "'storyboard.card'", owner: 'apps/vscode/src/contributionIds.ts' },
  { literal: "'gpt-5.6-sol'", owner: 'packages/story-model/src/contracts/providerCatalog.ts' },
  {
    literal: "'http://localhost:11434'",
    owner: 'packages/story-model/src/contracts/providerCatalog.ts',
  },
];

const OWNED_LITERAL_ROOTS = [
  path.join(REPO_ROOT, 'apps', 'vscode', 'src'),
  path.join(REPO_ROOT, 'apps', 'vscode', 'webview-ui', 'src'),
  ...SHARED_PACKAGES.map((name) => path.join(PACKAGES_ROOT, name, 'src')),
  path.join(REPO_ROOT, 'apps', 'cli', 'src'),
];

function checkOwnersStillHoldTheirLiterals(failures) {
  for (const { literal, owner } of OWNED_LITERALS) {
    const ownerPath = path.join(REPO_ROOT, owner);
    const isHeldByOwner = fs.existsSync(ownerPath) && fs.readFileSync(ownerPath, 'utf8').includes(literal);

    if (!isHeldByOwner) {
      failures.push(`OWNED_LITERALS names ${owner} as the owner of ${literal}, but that file does not hold it`);
    }
  }
}

function checkOwnedLiterals(failures) {
  checkOwnersStillHoldTheirLiterals(failures);

  for (const root of OWNED_LITERAL_ROOTS) {
    if (!fs.existsSync(root)) {
      continue;
    }

    for (const filePath of collectSourceFiles(root)) {
      const relative = path.relative(REPO_ROOT, filePath).replaceAll(path.sep, '/');
      const text = fs.readFileSync(filePath, 'utf8');

      for (const { literal, owner, alsoAllowed = [] } of OWNED_LITERALS) {
        if (relative === owner || alsoAllowed.includes(relative) || !text.includes(literal)) {
          continue;
        }

        failures.push(`${relative} repeats ${literal}, which ${owner} owns`);
      }
    }
  }
}

const WEBVIEW_ROOT = path.join(REPO_ROOT, 'apps', 'vscode', 'webview-ui', 'src');

// The webview bundle has no architecture check of its own, so its alias rule is kept here.
function checkWebviewAliases(failures) {
  const requireWebviewAlias = requireAliasForSourceImport(WEBVIEW_ROOT, '@webview/');

  for (const filePath of collectSourceFiles(WEBVIEW_ROOT)) {
    for (const statement of parseSourceFile(filePath).statements) {
      const importPath = getImportPath(statement);

      if (!importPath) {
        continue;
      }

      requireWebviewAlias(filePath, importPath, statement, (message, from, target) => {
        const toRepo = (file) => path.relative(REPO_ROOT, file).replaceAll(path.sep, '/');
        failures.push(`webview ${message}: ${toRepo(from)} -> ${toRepo(target)}`);
      });
    }
  }
}

// Another module is reached through its desk. A module package keeps its desk and its build file at
// the top of `src/`, so its entry re-exports those two and nothing from a role folder. What the
// entries still export beyond them is listed in nonDeskExportsToRemove.json, which only shrinks.
// The composition root, the host ports with their Node adapters and the shared vocabulary have no desk.
const PACKAGES_WITHOUT_DESK = ['story-app', 'story-bundles', 'story-host-node', 'story-host', 'story-model'];
const DESK_ONLY_PACKAGES = PACKAGE_ORDER.filter((name) => !PACKAGES_WITHOUT_DESK.includes(name));
const NON_DESK_EXPORTS_FILE = path.join(REPO_ROOT, 'scripts', 'architecture', 'nonDeskExportsToRemove.json');
const NON_DESK_EXPORTS_TO_REMOVE = JSON.parse(fs.readFileSync(NON_DESK_EXPORTS_FILE, 'utf8'));

function listEntryReExports(name) {
  const entryPath = path.join(PACKAGES_ROOT, name, 'src', 'index.ts');
  const reExports = [];

  for (const statement of parseSourceFile(entryPath).statements) {
    if (!ts.isExportDeclaration(statement) || !statement.moduleSpecifier) {
      continue;
    }

    const names = statement.exportClause
      ? statement.exportClause.elements.map((element) => element.name.text)
      : ['*'];
    reExports.push({ specifier: statement.moduleSpecifier.text, names });
  }

  return reExports;
}

function checkEntryExportsOnlyDesk(name, failures) {
  const prefix = PACKAGE_INTERNAL_PREFIXES[name];
  const listed = NON_DESK_EXPORTS_TO_REMOVE[name] ?? {};
  const seen = new Set();

  for (const { specifier, names } of listEntryReExports(name)) {
    const subpath = specifier.startsWith(prefix) ? specifier.slice(prefix.length) : specifier;
    const isDeskOrBuildFile = specifier.startsWith(prefix) && !subpath.includes('/');

    if (isDeskOrBuildFile) {
      continue;
    }

    for (const exported of names) {
      if ((listed[subpath] ?? []).includes(exported)) {
        seen.add(`${subpath}:${exported}`);
      } else {
        failures.push(
          `${name} exports ${exported} from ${specifier}; its entry exports only the desk and the build file`,
        );
      }
    }
  }

  for (const [subpath, names] of Object.entries(listed)) {
    for (const exported of names.filter((listedName) => !seen.has(`${subpath}:${listedName}`))) {
      failures.push(
        `${name} no longer exports ${exported} from ${subpath}; remove it from nonDeskExportsToRemove.json`,
      );
    }
  }
}

function checkDeskOnlyEntries(failures) {
  for (const name of DESK_ONLY_PACKAGES) {
    checkEntryExportsOnlyDesk(name, failures);
  }

  for (const name of Object.keys(NON_DESK_EXPORTS_TO_REMOVE)) {
    if (!DESK_ONLY_PACKAGES.includes(name)) {
      failures.push(`nonDeskExportsToRemove.json lists ${name}, which has no desk to check`);
    }
  }
}

function countNonDeskExportsToRemove() {
  return Object.values(NON_DESK_EXPORTS_TO_REMOVE)
    .flatMap((byModule) => Object.values(byModule))
    .reduce((sum, names) => sum + names.length, 0);
}

const failures = [];

checkSharedPackages(failures);
checkWebviewAliases(failures);
checkOwnedLiterals(failures);
checkDeskOnlyEntries(failures);

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`Workspace architecture check failed: ${failure}`);
  }
  process.exitCode = 1;
} else {
  console.log(
    `Workspace architecture check passed: ${summary.join(', ')}, ${OWNED_LITERALS.length} owned literals, ${countNonDeskExportsToRemove()} non-desk exports and ${countSiblingImportsToRemove()} sibling module imports still to remove.`,
  );
}
