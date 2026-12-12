import fs from 'node:fs';
import path from 'node:path';

import ts from './orphanTypescript.mjs';

const SCRIPT_FILE = /\.(?:[cm]?[jt]sx?)$/;
const RESOLVE_SUFFIXES = [
  '',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.mjs',
  '.js',
  '.cjs',
  '.json',
  '/index.ts',
  '/index.tsx',
  '/index.mjs',
  '/index.js',
];
const DECLARATION_FILE = /\.d\.[cm]?ts$/;

export function globToRegExp(glob) {
  let pattern = '';
  for (let index = 0; index < glob.length; index += 1) {
    const character = glob[index];
    if (character === '*' && glob[index + 1] === '*') {
      pattern += glob[index + 2] === '/' ? '(?:.*/)?' : '.*';
      index += glob[index + 2] === '/' ? 2 : 1;
    } else if (character === '*') {
      pattern += '[^/]*';
    } else if (character === '?') {
      pattern += '[^/]';
    } else {
      pattern += character.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${pattern}$`);
}

export function matchesAny(file, globs) {
  return globs.some((glob) => globToRegExp(glob).test(file));
}

export function isScriptFile(file) {
  return SCRIPT_FILE.test(file);
}

export function isDeclarationFile(file) {
  return DECLARATION_FILE.test(file);
}

export function scriptKindOf(file) {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (file.endsWith('.jsx')) return ts.ScriptKind.JSX;
  return /\.[cm]?js$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
}

export function hasExportModifier(node) {
  return (ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  );
}

function toPosix(file) {
  return file.split(path.sep).join('/');
}

function readPathAliases(root, project) {
  const configPath = path.join(root, project.tsconfig);
  const parsed = ts.getParsedCommandLineOfConfigFile(
    configPath,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  const options = parsed?.options ?? {};
  const baseDirectory = options.pathsBasePath ?? options.baseUrl ?? path.dirname(configPath);
  return Object.entries(options.paths ?? {}).map(([pattern, targets]) => ({
    pattern,
    targets: targets.map((target) =>
      toPosix(path.relative(root, path.resolve(baseDirectory, target))),
    ),
  }));
}

function entryOf(manifest) {
  const exported = manifest.exports;
  const main = typeof exported === 'string' ? exported : exported?.['.'];
  const mainPath = typeof main === 'string' ? main : (main?.types ?? main?.import ?? main?.default);
  return mainPath ?? manifest.types ?? manifest.main;
}

function subpathImportsOf(manifest) {
  return Object.entries(manifest.imports ?? {})
    .map(([key, target]) => ({
      key,
      target: typeof target === 'string' ? target : (target?.types ?? target?.default),
    }))
    .filter((entry) => typeof entry.target === 'string');
}

function readWorkspacePackages(root, files) {
  const packages = [];
  for (const file of files.filter(
    (candidate) => path.posix.basename(candidate) === 'package.json',
  )) {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    const directory = path.posix.dirname(file);
    const entry = entryOf(manifest);
    packages.push({
      name: manifest.name,
      directory: directory === '.' ? '' : `${directory}/`,
      entry: entry === undefined ? undefined : path.posix.join(directory, entry),
      exports:
        typeof manifest.exports === 'object' && manifest.exports !== null ? manifest.exports : {},
      imports: subpathImportsOf(manifest),
    });
  }
  return packages;
}

function matchPattern(specifier, pattern) {
  const star = pattern.indexOf('*');
  if (star === -1) return specifier === pattern ? '' : undefined;
  const prefix = pattern.slice(0, star);
  const suffix = pattern.slice(star + 1);
  const isMatch =
    specifier.startsWith(prefix) &&
    specifier.endsWith(suffix) &&
    specifier.length >= prefix.length + suffix.length;
  return isMatch ? specifier.slice(prefix.length, specifier.length - suffix.length) : undefined;
}

function longestOwner(file, owners) {
  return owners
    .filter((owner) => file.startsWith(owner.owns))
    .sort((left, right) => right.owns.length - left.owns.length)[0];
}

function namesOfImportClause(clause) {
  if (clause === undefined) return { names: [], isWhole: true };
  const names = [];
  let isWhole = clause.name !== undefined;
  const bindings = clause.namedBindings;
  if (bindings !== undefined && ts.isNamespaceImport(bindings)) isWhole = true;
  if (bindings !== undefined && ts.isNamedImports(bindings)) {
    for (const element of bindings.elements)
      names.push((element.propertyName ?? element.name).text);
  }
  return { names, isWhole };
}

export class OrphanRepository {
  constructor({ root, files, config }) {
    this.root = root;
    this.files = files;
    this.fileSet = new Set(files);
    this.config = config;
    this.projects = config.projects.map((project) => ({
      owns: project.owns,
      aliases: readPathAliases(root, project),
    }));
    this.extraAliases = config.aliases ?? [];
    this.packages = readWorkspacePackages(root, files);
    this.packagesByName = new Map(
      this.packages.filter((entry) => entry.name !== undefined).map((entry) => [entry.name, entry]),
    );
    this.sources = new Map();
    this.references = new Map();
    this.exports = new Map();
  }

  sourceOf(file) {
    if (!this.sources.has(file)) {
      const text = fs.readFileSync(path.join(this.root, file), 'utf8');
      this.sources.set(
        file,
        ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKindOf(file)),
      );
    }
    return this.sources.get(file);
  }

  resolveFile(candidate) {
    const normalized = path.posix.normalize(candidate);
    const tries = RESOLVE_SUFFIXES.map((suffix) => `${normalized}${suffix}`);
    if (/\.[cm]?js$/.test(normalized))
      tries.push(normalized.replace(/\.([cm]?)js$/, '.$1ts'), normalized.replace(/\.js$/, '.tsx'));
    return tries.find((attempt) => this.fileSet.has(attempt));
  }

  resolve(fromFile, specifier) {
    if (specifier.startsWith('.'))
      return this.resolveFile(path.posix.join(path.posix.dirname(fromFile), specifier));
    for (const alias of this.extraAliases) {
      if (alias.specifier === specifier && matchesAny(fromFile, alias.files))
        return this.resolveFile(alias.target);
    }
    const project = longestOwner(fromFile, this.projects);
    for (const alias of project?.aliases ?? []) {
      const captured = matchPattern(specifier, alias.pattern);
      if (captured === undefined) continue;
      for (const target of alias.targets) {
        const resolved = this.resolveFile(target.replace('*', captured));
        if (resolved !== undefined) return resolved;
      }
    }
    if (specifier.startsWith('#')) return this.resolveSubpathImport(fromFile, specifier);
    return this.resolveWorkspacePackage(specifier);
  }

  resolveSubpathImport(fromFile, specifier) {
    const owner = longestOwner(
      fromFile,
      this.packages.map((entry) => ({ ...entry, owns: entry.directory })),
    );
    for (const entry of owner?.imports ?? []) {
      const captured = matchPattern(specifier, entry.key);
      if (captured !== undefined)
        return this.resolveFile(
          path.posix.join(owner.directory, entry.target.replace('*', captured)),
        );
    }
    return undefined;
  }

  resolveWorkspacePackage(specifier) {
    const name = specifier.startsWith('@')
      ? specifier.split('/').slice(0, 2).join('/')
      : specifier.split('/')[0];
    const workspace = this.packagesByName.get(name);
    if (workspace === undefined) return undefined;
    if (name === specifier)
      return workspace.entry === undefined ? undefined : this.resolveFile(workspace.entry);
    const subpath = `.${specifier.slice(name.length)}`;
    const target = workspace.exports[subpath];
    const targetPath = typeof target === 'string' ? target : (target?.types ?? target?.default);
    return targetPath === undefined
      ? undefined
      : this.resolveFile(path.posix.join(workspace.directory, targetPath));
  }

  isLocalSpecifier(fromFile, specifier) {
    if (specifier.startsWith('.') || specifier.startsWith('#')) return true;
    const aliasPrefixes = (longestOwner(fromFile, this.projects)?.aliases ?? []).map(
      (alias) => alias.pattern.split('*')[0],
    );
    const workspaceNames = [...this.packagesByName.keys()];
    return (
      aliasPrefixes.some((prefix) => prefix !== '' && specifier.startsWith(prefix)) ||
      workspaceNames.some((name) => specifier === name || specifier.startsWith(`${name}/`))
    );
  }

  referencesOf(file) {
    if (this.references.has(file)) return this.references.get(file);
    const found = [];
    const add = (specifier, names, isWhole, isReexport) =>
      found.push({ specifier, names, isWhole, isReexport });
    const visit = (node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const { names, isWhole } = namesOfImportClause(node.importClause);
        add(node.moduleSpecifier.text, names, isWhole, false);
      } else if (
        ts.isExportDeclaration(node) &&
        node.moduleSpecifier !== undefined &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        const clause = node.exportClause;
        const isNamed = clause !== undefined && ts.isNamedExports(clause);
        add(
          node.moduleSpecifier.text,
          isNamed
            ? clause.elements.map((element) => (element.propertyName ?? element.name).text)
            : [],
          !isNamed,
          true,
        );
      } else if (ts.isCallExpression(node)) {
        const [argument] = node.arguments;
        const callee = node.expression;
        const isDynamicImport = callee.kind === ts.SyntaxKind.ImportKeyword;
        const isRequire = ts.isIdentifier(callee) && callee.text === 'require';
        const isModuleMock =
          ts.isPropertyAccessExpression(callee) &&
          ['mock', 'doMock', 'importActual'].includes(callee.name.text);
        if (
          (isDynamicImport || isRequire || isModuleMock) &&
          argument !== undefined &&
          ts.isStringLiteralLike(argument)
        )
          add(argument.text, [], true, false);
      } else if (
        ts.isImportTypeNode(node) &&
        ts.isLiteralTypeNode(node.argument) &&
        ts.isStringLiteral(node.argument.literal)
      ) {
        const qualifier = node.qualifier;
        const first =
          qualifier === undefined
            ? undefined
            : ts.isIdentifier(qualifier)
              ? qualifier
              : qualifier.left;
        add(
          node.argument.literal.text,
          first !== undefined && ts.isIdentifier(first) ? [first.text] : [],
          qualifier === undefined,
          false,
        );
      }
      ts.forEachChild(node, visit);
    };
    visit(this.sourceOf(file));
    this.references.set(file, found);
    return found;
  }

  exportsOf(file) {
    if (this.exports.has(file)) return this.exports.get(file);
    const local = new Map();
    const reexports = new Map();
    const stars = [];
    for (const statement of this.sourceOf(file).statements) {
      if (ts.isExportDeclaration(statement)) {
        const clause = statement.exportClause;
        const target =
          statement.moduleSpecifier !== undefined && ts.isStringLiteral(statement.moduleSpecifier)
            ? statement.moduleSpecifier.text
            : undefined;
        if (target !== undefined && (clause === undefined || ts.isNamespaceExport(clause))) {
          stars.push(target);
        } else if (clause !== undefined && ts.isNamedExports(clause)) {
          for (const element of clause.elements) {
            if (target === undefined)
              local.set(element.name.text, { kind: 'export-list', node: element.name });
            else
              reexports.set(element.name.text, {
                specifier: target,
                name: (element.propertyName ?? element.name).text,
              });
          }
        }
      } else if (ts.isExportAssignment(statement)) {
        local.set('default', { kind: 'default', node: statement });
      } else if (hasExportModifier(statement)) {
        for (const declared of declaredNamesOf(statement)) local.set(declared.name, declared);
      }
    }
    const result = { local, reexports, stars };
    this.exports.set(file, result);
    return result;
  }

  definingFile(file, name, seen = new Set()) {
    const key = `${file}#${name}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const { local, reexports, stars } = this.exportsOf(file);
    if (local.has(name)) return { file, name };
    const reexport = reexports.get(name);
    if (reexport !== undefined) {
      const target = this.resolve(file, reexport.specifier);
      return target === undefined ? undefined : this.definingFile(target, reexport.name, seen);
    }
    for (const specifier of stars) {
      const target = this.resolve(file, specifier);
      const found = target === undefined ? undefined : this.definingFile(target, name, seen);
      if (found !== undefined) return found;
    }
    return undefined;
  }
}

function kindOfStatement(statement) {
  if (ts.isFunctionDeclaration(statement)) return 'function';
  if (ts.isClassDeclaration(statement)) return 'class';
  if (ts.isInterfaceDeclaration(statement)) return 'interface';
  if (ts.isTypeAliasDeclaration(statement)) return 'type';
  if (ts.isEnumDeclaration(statement)) return 'enum';
  if (ts.isVariableStatement(statement)) return 'const';
  return 'other';
}

export function declaredNamesOf(statement) {
  const kind = kindOfStatement(statement);
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations
      .filter((declaration) => ts.isIdentifier(declaration.name))
      .map((declaration) => ({ name: declaration.name.text, kind, node: declaration.name }));
  }
  const isDefault = (ts.canHaveModifiers(statement) ? (ts.getModifiers(statement) ?? []) : []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword,
  );
  if (isDefault) return [{ name: 'default', kind, node: statement.name ?? statement }];
  return statement.name !== undefined && ts.isIdentifier(statement.name)
    ? [{ name: statement.name.text, kind, node: statement.name }]
    : [];
}
