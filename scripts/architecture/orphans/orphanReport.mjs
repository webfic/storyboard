import ts from './orphanTypescript.mjs';

import { isDeclarationFile, isScriptFile, matchesAny, OrphanRepository } from './orphanImports.mjs';
import { MemberUsageCollector } from './orphanMembers.mjs';
import { UsageCollector } from './orphanUsage.mjs';

function countLocalUses(repository, file, names) {
  const declarationNodes = new Set([...names.values()].map((declared) => declared.node));
  const counts = new Map();
  const visit = (node) => {
    const isUse =
      ts.isIdentifier(node) &&
      names.has(node.text) &&
      !declarationNodes.has(node) &&
      !ts.isExportSpecifier(node.parent);
    if (isUse) counts.set(node.text, (counts.get(node.text) ?? 0) + 1);
    ts.forEachChild(node, visit);
  };
  visit(repository.sourceOf(file));
  return counts;
}

function verdictOf({ isUsedByProduct, isUsedByTests }) {
  if (isUsedByProduct) return undefined;
  return isUsedByTests ? 'tests' : 'none';
}

export class OrphanReport {
  constructor({ root, files, config, exceptions = [] }) {
    this.root = root;
    this.files = files;
    this.config = config;
    this.exceptions = exceptions;
    this.repository = new OrphanRepository({ root, files, config });
    this.scriptFiles = files.filter((file) => isScriptFile(file) && !isDeclarationFile(file));
  }

  run({ shouldCheckMembers = true } = {}) {
    const collector = new UsageCollector(this.repository);
    const roots = (globs) => this.scriptFiles.filter((file) => matchesAny(file, globs ?? []));
    const product = collector.collect([
      ...roots(this.config.productRoots),
      ...roots(this.config.toolRoots),
    ]);
    const tests = collector.collect(roots(this.config.testRoots));
    const categoryOf = (file) =>
      product.reached.has(file) ? 'product' : tests.reached.has(file) ? 'test' : undefined;
    const findings = [
      ...this.findFiles(product, tests),
      ...this.findNames(product, tests),
      ...(shouldCheckMembers ? this.findMembers(product, categoryOf) : []),
    ];
    return this.applyExceptions(findings, {
      shouldCheckMembers,
      unresolved: [...product.unresolved, ...tests.unresolved],
    });
  }

  reportedSources() {
    return this.scriptFiles.filter((file) => matchesAny(file, this.config.reportedSources));
  }

  findFiles(product, tests) {
    const findings = [];
    for (const file of this.reportedSources()) {
      const verdict = verdictOf({
        isUsedByProduct: product.reached.has(file),
        isUsedByTests: tests.reached.has(file),
      });
      if (verdict !== undefined) findings.push({ kind: 'file', target: file, verdict });
    }
    for (const file of this.scriptFiles.filter((candidate) =>
      matchesAny(candidate, this.config.testSources ?? []),
    )) {
      if (!product.reached.has(file) && !tests.reached.has(file))
        findings.push({ kind: 'file', target: file, verdict: 'none' });
    }
    return findings;
  }

  findNames(product, tests) {
    const keptExports = this.config.keep?.exports ?? {};
    const findings = [];
    for (const file of this.reportedSources().filter((candidate) =>
      product.reached.has(candidate),
    )) {
      const { local } = this.repository.exportsOf(file);
      const localUses = countLocalUses(this.repository, file, local);
      for (const name of local.keys()) {
        if ((keptExports[file] ?? []).includes(name)) continue;
        const key = `${file}#${name}`;
        const isUsedByProduct = product.usedNames.has(key) || (localUses.get(name) ?? 0) > 0;
        const verdict = verdictOf({ isUsedByProduct, isUsedByTests: tests.usedNames.has(key) });
        if (verdict !== undefined) findings.push({ kind: 'name', target: key, verdict });
      }
    }
    return findings;
  }

  findMembers(product, categoryOf) {
    const keptNames = new Set(this.config.keep?.memberNames ?? []);
    const shouldKeepErrorMembers = this.config.keep?.errorClassMembers === true;
    const candidates = this.reportedSources().filter(
      (file) => product.reached.has(file) && /\.tsx?$/.test(file),
    );
    const usage = new MemberUsageCollector({
      root: this.root,
      files: this.files,
      config: this.config,
    }).collect(candidates, categoryOf);
    const findings = [];
    for (const entry of usage.values()) {
      if (
        keptNames.has(entry.member) ||
        entry.implementsLibraryMember ||
        (shouldKeepErrorMembers && entry.isErrorMember)
      )
        continue;
      const verdict = verdictOf({
        isUsedByProduct: entry.product > 0,
        isUsedByTests: entry.tests > 0,
      });
      if (verdict !== undefined) findings.push({ kind: 'member', target: entry.target, verdict });
    }
    return findings;
  }

  applyExceptions(findings, { shouldCheckMembers, unresolved }) {
    const excepted = new Set(this.exceptions.map((exception) => exception.target));
    const matched = new Set(
      findings.filter((finding) => excepted.has(finding.target)).map((finding) => finding.target),
    );
    const isMemberTarget = (target) => /#[^#]+\.[^#]+$/.test(target);
    return {
      findings: findings.filter((finding) => !excepted.has(finding.target)),
      staleExceptions: this.exceptions.filter(
        (exception) =>
          !matched.has(exception.target) &&
          (shouldCheckMembers || !isMemberTarget(exception.target)),
      ),
      unresolved,
    };
  }
}
