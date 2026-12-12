import fs from 'node:fs';
import path from 'node:path';

import ts from './orphanTypescript.mjs';

import { isDeclarationFile } from './orphanImports.mjs';

const ERROR_BASE_CLASS = /Error$/;
const PARAMETER_PROPERTY_MODIFIERS = new Set([
  ts.SyntaxKind.PublicKeyword,
  ts.SyntaxKind.ProtectedKeyword,
  ts.SyntaxKind.PrivateKeyword,
  ts.SyntaxKind.ReadonlyKeyword,
]);

function toPosix(file) {
  return file.split(path.sep).join('/');
}

function modifiersOf(node) {
  return ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : [];
}

function isPrivateMember(member) {
  const isPrivateKeyword = modifiersOf(member).some(
    (modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword,
  );
  return isPrivateKeyword || (member.name !== undefined && ts.isPrivateIdentifier(member.name));
}

function extendsError(declaration) {
  return (declaration.heritageClauses ?? []).some(
    (clause) =>
      clause.token === ts.SyntaxKind.ExtendsKeyword &&
      clause.types.some((type) => ERROR_BASE_CLASS.test(type.expression.getText())),
  );
}

function membersOf(declaration) {
  const constructor = declaration.members.find(ts.isConstructorDeclaration);
  const parameterProperties = (constructor?.parameters ?? []).filter((parameter) =>
    modifiersOf(parameter).some((modifier) => PARAMETER_PROPERTY_MODIFIERS.has(modifier.kind)),
  );
  return [...declaration.members, ...parameterProperties].filter(
    (member) =>
      !ts.isConstructorDeclaration(member) &&
      !isPrivateMember(member) &&
      member.name !== undefined &&
      ts.isIdentifier(member.name),
  );
}

function projectOwning(file, projects) {
  return projects
    .filter((project) => file.startsWith(project.owns))
    .sort((left, right) => right.owns.length - left.owns.length)[0];
}

function createLanguageService(root, project, files, projects) {
  const configPath = path.join(root, project.tsconfig);
  const parsed = ts.getParsedCommandLineOfConfigFile(
    configPath,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  const ownedScripts = files
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !isDeclarationFile(file) &&
        projectOwning(file, projects) === project,
    )
    .map((file) => path.join(root, file));
  const rootNames = [...new Set([...(parsed?.fileNames ?? []), ...ownedScripts])];
  const host = {
    getScriptFileNames: () => rootNames,
    getScriptVersion: () => '1',
    getScriptSnapshot: (fileName) =>
      fs.existsSync(fileName)
        ? ts.ScriptSnapshot.fromString(fs.readFileSync(fileName, 'utf8'))
        : undefined,
    getCurrentDirectory: () => path.dirname(configPath),
    getCompilationSettings: () => ({ ...(parsed?.options ?? {}), noEmit: true }),
    getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
  };
  return ts.createLanguageService(host, ts.createDocumentRegistry());
}

export class MemberUsageCollector {
  constructor({ root, files, config }) {
    this.root = root;
    this.files = files;
    this.config = config;
  }

  collect(candidateFiles, categoryOf) {
    const usage = new Map();
    const candidates = new Set(candidateFiles);
    for (const project of this.config.projects) {
      const service = createLanguageService(this.root, project, this.files, this.config.projects);
      const program = service.getProgram();
      for (const sourceFile of program.getSourceFiles()) {
        const file = toPosix(path.relative(this.root, sourceFile.fileName));
        if (!candidates.has(file)) continue;
        this.collectFile(service, sourceFile, file, categoryOf, usage);
      }
    }
    return usage;
  }

  collectFile(service, sourceFile, file, categoryOf, usage) {
    const visit = (node) => {
      if (ts.isClassDeclaration(node) && node.name !== undefined) {
        for (const member of membersOf(node))
          this.countMember(service, sourceFile, file, node, member, categoryOf, usage);
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }

  countMember(service, sourceFile, file, declaration, member, categoryOf, usage) {
    const target = `${file}#${declaration.name.text}.${member.name.text}`;
    const entry = usage.get(target) ?? {
      target,
      className: declaration.name.text,
      member: member.name.text,
      isErrorMember: extendsError(declaration),
      implementsLibraryMember: false,
      product: 0,
      tests: 0,
    };
    const position = member.name.getStart();
    for (const group of service.findReferences(sourceFile.fileName, position) ?? []) {
      const definitionFile = group.definition.fileName;
      if (definitionFile.includes('/node_modules/') || isDeclarationFile(definitionFile))
        entry.implementsLibraryMember = true;
      for (const reference of group.references) {
        const isOwnDeclaration =
          reference.fileName === sourceFile.fileName && reference.textSpan.start === position;
        if (isOwnDeclaration || reference.isDefinition) continue;
        const category = categoryOf(toPosix(path.relative(this.root, reference.fileName)));
        if (category === 'product') entry.product += 1;
        if (category === 'test') entry.tests += 1;
      }
    }
    usage.set(target, entry);
  }
}
