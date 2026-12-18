import fs from 'node:fs';
import { builtinModules } from 'node:module';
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
// the CLI just as much as the desktop app, and an owned literal may be repeated from any workspace. Each app's own `scripts/check-architecture.mjs` keeps only its own layer rules.

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PACKAGES_ROOT = path.join(REPO_ROOT, 'packages');
const SHARED_PACKAGES = [
  'story-app',
  'story-model',
  'story-rpc',
  'story-contracts',
  'story-format',
  'story-ai',
  'story-settings',
  'story-bundles',
  'story-cache',
  'story-host',
  'story-host-node',
  'story-host-web',
  'story-cards',
  'story-scenes',
  'story-planning',
  'story-memory',
  'story-drafts',
  'story-notes',
  'story-interviews',
  'story-studio',
  'story-workspace',
  'story-novel',
  'story-ui',
  'story-rpc-host',
];
// Each package addresses its own files through a Node subpath import declared in its package.json.
// The prefix is private to the package: reaching for another one's would bind two packages through
// a path instead of through the entry point that is their actual contract.
const PACKAGE_INTERNAL_PREFIXES = {
  'story-app': '#app/',
  'story-model': '#model/',
  'story-rpc': '#rpc/',
  'story-contracts': '#contracts/',
  'story-format': '#format/',
  'story-ai': '#ai/',
  'story-settings': '#settings/',
  'story-bundles': '#bundles/',
  'story-cache': '#cache/',
  'story-host': '#host/',
  'story-host-node': '#host-node/',
  'story-host-web': '#host-web/',
  'story-cards': '#cards/',
  'story-scenes': '#scenes/',
  'story-planning': '#planning/',
  'story-memory': '#memory/',
  'story-drafts': '#drafts/',
  'story-notes': '#notes/',
  'story-interviews': '#interviews/',
  'story-studio': '#studio/',
  'story-workspace': '#workspace/',
  'story-novel': '#novel/',
  'story-ui': '#ui/',
  'story-rpc-host': '#rpc-host/',
};

// Three layers. story-app, the composition root that holds every flow, may import any package. A
// module package imports only base packages, never another module package: what two modules share
// is a contract in story-model, and a flow that needs two modules lives in story-app. A base
// package imports only the base packages after it in BASE_PACKAGE_ORDER.
const APP_PACKAGE = 'story-app';
const MODULE_PACKAGES = [
  'story-novel',
  'story-workspace',
  'story-studio',
  'story-interviews',
  'story-notes',
  'story-drafts',
  'story-memory',
  'story-planning',
  'story-scenes',
  'story-cards',
];
const BASE_PACKAGE_ORDER = [
  'story-ai',
  'story-host-node',
  'story-host-web',
  'story-settings',
  'story-bundles',
  'story-cache',
  'story-host',
  'story-model',
  'story-rpc',
  'story-contracts',
  'story-format',
];
// The screens run in a browser, so what they read is kept in packages that use no Node module: the
// file format, the AI contracts and records, and the RPC contract.
const BROWSER_SAFE_PACKAGES = ['story-rpc', 'story-contracts', 'story-format'];
const RPC_CONTRACT_PACKAGE = 'story-rpc';
// A fourth layer beside story-app, for the apps with screens: story-ui draws them and reads only the
// browser-safe packages; story-rpc-host answers them through story-app. They are the only packages
// that speak the RPC contract, and no package imports them.
const SCREEN_PACKAGE_IMPORTS = {
  'story-ui': BROWSER_SAFE_PACKAGES,
  'story-rpc-host': [APP_PACKAGE, ...BASE_PACKAGE_ORDER],
};
// The engine runs inside a phone's web view worker as well as on Node, and the screens in a browser,
// so only the Node host may use Node: every other package imports no Node module. No package imports
// a host package (the Node host or the browser host): the apps hand their adapters to the engine.
const NODE_HOST_PACKAGE = 'story-host-node';
const HOST_PACKAGES = [NODE_HOST_PACKAGE, 'story-host-web'];
const BROWSER_PACKAGES = SHARED_PACKAGES.filter((name) => name !== NODE_HOST_PACKAGE);

function packageNameOf(importPath) {
  const match = /^@storyboard\/([^/]+)/.exec(importPath);
  return match ? match[1] : null;
}

function isNodeModule(importPath) {
  return importPath.startsWith('node:') || builtinModules.includes(importPath.split('/')[0]);
}

function layerOf(name) {
  if (name === APP_PACKAGE) {
    return 'app';
  }
  if (MODULE_PACKAGES.includes(name)) {
    return 'module';
  }
  if (name in SCREEN_PACKAGE_IMPORTS) {
    return 'screen';
  }
  return BASE_PACKAGE_ORDER.includes(name) ? 'base' : undefined;
}

function checkPackageHasLayer(name, failures) {
  if (layerOf(name) === undefined) {
    failures.push(
      `${name} is in no layer: add it to MODULE_PACKAGES, BASE_PACKAGE_ORDER or SCREEN_PACKAGE_IMPORTS`,
    );
  }
}

function checkImportLayer(name, importPath, relative, failures) {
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

  const importerLayer = layerOf(name);
  const importedLayer = layerOf(imported);

  if (importedLayer === 'screen') {
    failures.push(`${name} imports ${imported}; only the apps with screens import a screen package: ${relative}`);
    return;
  }

  if (importerLayer === 'screen') {
    const allowed = SCREEN_PACKAGE_IMPORTS[name];
    if (!allowed.includes(imported)) {
      failures.push(`${name} imports ${imported}; it imports only ${allowed.join(', ')}: ${relative}`);
    }
    return;
  }

  if (imported === RPC_CONTRACT_PACKAGE) {
    failures.push(`${name} imports ${imported}; only the screen packages speak the RPC contract: ${relative}`);
    return;
  }

  if (importerLayer === 'app') {
    return;
  }

  if (importedLayer === 'module' && importerLayer === 'module') {
    failures.push(
      `${name} imports the module ${imported}; a module imports only base packages (put the contract in story-model, or the flow in story-app): ${relative}`,
    );
    return;
  }

  if (importedLayer !== 'base') {
    failures.push(`${name} imports ${imported}, which is not in a layer below it: ${relative}`);
    return;
  }

  const isBaseImportedBelow =
    BASE_PACKAGE_ORDER.indexOf(imported) > BASE_PACKAGE_ORDER.indexOf(name);
  if (importerLayer === 'base' && !isBaseImportedBelow) {
    failures.push(`${name} imports ${imported}, which is not below it in BASE_PACKAGE_ORDER: ${relative}`);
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
  for (const name of SHARED_PACKAGES) {
    checkPackageHasLayer(name, failures);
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

        checkImportLayer(name, importPath, relative, failures);

        if (BROWSER_PACKAGES.includes(name) && isNodeModule(importPath)) {
          failures.push(`${name} imports the Node module ${importPath}, but this package also runs where there is no Node (a browser or a web view worker): ${relative}`);
        }

        if (HOST_PACKAGES.includes(packageNameOf(importPath)) && packageNameOf(importPath) !== name) {
          failures.push(`${name} imports ${importPath}, which only the apps hand to the engine: ${relative}`);
        }

        if (importPath.startsWith('@/')) {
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
}

// 값 하나를 한 파일만 갖게 만들어 두어도, 다음 사람이 급할 때 리터럴을 다시 적으면 원래대로
// 돌아간다. 소유자가 정해진 문자열은 그 파일 밖에서 보이면 실패시킨다 — 테스트와 달리 이 검사는
// «아직 아무도 쓰지 않는 새 사본»도 잡는다.
const OWNED_LITERALS = [
  { literal: "'.storyboard/project.json'", owner: 'packages/story-format/src/format/paths.ts' },
  { literal: "'gpt-5.6-sol'", owner: 'packages/story-contracts/src/contracts/providerCatalog.ts' },
  {
    literal: "'http://localhost:11434'",
    owner: 'packages/story-contracts/src/contracts/providerCatalog.ts',
  },
];

const OWNED_LITERAL_ROOTS = [
  ...SHARED_PACKAGES.map((name) => path.join(PACKAGES_ROOT, name, 'src')),
  path.join(REPO_ROOT, 'apps', 'cli', 'src'),
  path.join(REPO_ROOT, 'apps', 'desktop', 'src'),
  path.join(REPO_ROOT, 'apps', 'mobile', 'src'),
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

// A package entry is the package's public surface, so it names what it exports and exports only
// what another package or an app actually imports from it. A name only tests use stays in its
// module, and the test imports that module directly.
const APP_SOURCE_ROOTS = ['apps/cli/src', 'apps/desktop/src', 'apps/mobile/src', 'tests/packages/harness'];

function listPackageEntries(name) {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(PACKAGES_ROOT, name, 'package.json'), 'utf8'),
  );
  return Object.entries(manifest.exports ?? {})
    .map(([subpath, target]) => ({
      specifier: subpath === '.' ? `@storyboard/${name}` : `@storyboard/${name}/${subpath.replace(/^\.\//, '')}`,
      file: path.join(PACKAGES_ROOT, name, typeof target === 'string' ? target : target.default),
    }))
    .filter((entry) => fs.existsSync(entry.file));
}

function collectImportedEntryNames() {
  const importedNames = new Map();
  const roots = [
    ...SHARED_PACKAGES.map((name) => ({ owner: name, root: path.join(PACKAGES_ROOT, name, 'src') })),
    ...APP_SOURCE_ROOTS.map((root) => ({ owner: root, root: path.join(REPO_ROOT, root) })),
  ];

  for (const { owner, root } of roots) {
    for (const filePath of collectSourceFiles(root)) {
      for (const statement of parseSourceFile(filePath).statements) {
        const importPath = getImportPath(statement);
        if (!importPath?.startsWith('@storyboard/') || packageNameOf(importPath) === owner) {
          continue;
        }
        const bindings = ts.isImportDeclaration(statement)
          ? statement.importClause?.namedBindings
          : statement.exportClause;
        const names =
          bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings))
            ? bindings.elements.map((element) => (element.propertyName ?? element.name).text)
            : ['*'];
        const seen = importedNames.get(importPath) ?? new Set();
        names.forEach((importedName) => seen.add(importedName));
        importedNames.set(importPath, seen);
      }
    }
  }
  return importedNames;
}

function checkEntryExportsAreUsed(failures) {
  const importedNames = collectImportedEntryNames();

  for (const name of SHARED_PACKAGES) {
    for (const { specifier, file } of listPackageEntries(name)) {
      const seen = importedNames.get(specifier) ?? new Set();
      const relative = path.relative(REPO_ROOT, file);

      for (const statement of parseSourceFile(file).statements) {
        if (!ts.isExportDeclaration(statement)) {
          continue;
        }
        if (!statement.exportClause) {
          failures.push(`${relative} re-exports a whole module; name what the entry exports`);
          continue;
        }
        if (!ts.isNamedExports(statement.exportClause) || seen.has('*')) {
          continue;
        }
        for (const element of statement.exportClause.elements) {
          if (!seen.has(element.name.text)) {
            failures.push(
              `${relative} exports ${element.name.text}, which no other package or app source imports; drop it from the entry (a test imports its module directly)`,
            );
          }
        }
      }
    }
  }
}

// A workspace's package.json names the packages it stands on: every package it imports is declared
// there and every package declared there is imported. An app counts its tests and scripts too, and
// the package tests' workspace counts its tests and stubs.
const WORKSPACE_SOURCE_FOLDERS = {
  'apps/cli': ['src', 'test', 'scripts'],
  'apps/desktop': ['src', 'test', 'scripts'],
  'apps/mobile': ['src', 'test', 'scripts'],
  'tests/packages': ['unit', 'stubs', 'harness'],
  ...Object.fromEntries(SHARED_PACKAGES.map((name) => [`packages/${name}`, ['src']])),
};

function collectImportedPackageNames(filePath) {
  const names = new Set();
  const addPackageOf = (specifier) => {
    const name = packageNameOf(specifier);
    if (name) {
      names.add(name);
    }
  };
  const visit = (node) => {
    const importPath = getImportPath(node);
    if (importPath) {
      addPackageOf(importPath);
    }
    const isModuleCall =
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === 'vi.mock') &&
      node.arguments.length > 0 &&
      ts.isStringLiteral(node.arguments[0]);
    if (isModuleCall) {
      addPackageOf(node.arguments[0].text);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      addPackageOf(node.argument.literal.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(parseSourceFile(filePath));
  return names;
}

function checkDeclaredWorkspaceDependencies(failures) {
  for (const [workspace, folders] of Object.entries(WORKSPACE_SOURCE_FOLDERS)) {
    const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, workspace, 'package.json'), 'utf8'));
    const declared = new Set(
      Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
        .map(packageNameOf)
        .filter(Boolean),
    );
    const imported = new Set();
    for (const folder of folders) {
      for (const filePath of collectSourceFiles(path.join(REPO_ROOT, workspace, folder))) {
        collectImportedPackageNames(filePath).forEach((name) => imported.add(name));
      }
    }
    imported.delete(packageNameOf(manifest.name));

    for (const name of imported) {
      if (!declared.has(name)) {
        failures.push(`${workspace} imports @storyboard/${name}, which its package.json does not declare`);
      }
    }
    for (const name of declared) {
      if (!imported.has(name)) {
        failures.push(`${workspace} declares @storyboard/${name} in its package.json but imports nothing from it`);
      }
    }
  }
}

const failures = [];

checkSharedPackages(failures);
checkOwnedLiterals(failures);
checkEntryExportsAreUsed(failures);
checkDeclaredWorkspaceDependencies(failures);

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`Workspace architecture check failed: ${failure}`);
  }
  process.exitCode = 1;
} else {
  console.log(
    `Workspace architecture check passed: ${summary.join(', ')}, ${OWNED_LITERALS.length} owned literals.`,
  );
}
