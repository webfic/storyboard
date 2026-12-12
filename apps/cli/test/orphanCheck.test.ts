import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { OrphanReport } from '../../../scripts/architecture/orphans/orphanReport.mjs';

interface OrphanFinding {
  readonly kind: string;
  readonly target: string;
  readonly verdict: string;
}

interface OrphanResult {
  readonly findings: readonly OrphanFinding[];
  readonly staleExceptions: readonly { readonly target: string }[];
}

const appFiles: Readonly<Record<string, string>> = {
  'app/tsconfig.json': JSON.stringify({
    compilerOptions: {
      strict: true,
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      paths: { '@/*': ['./src/*'] },
    },
    include: ['src/**/*.ts'],
  }),
  'app/src/index.ts': [
    "import { ShapeError } from '@/errors';",
    "import { Store, usedFunction } from '@/library';",
    '',
    'export function main(): void {',
    '  new Store().save();',
    '  usedFunction();',
    "  throw new ShapeError('broken');",
    '}',
    '',
  ].join('\n'),
  'app/src/library.ts': [
    'export function usedFunction(): number {',
    '  return 1;',
    '}',
    '',
    'export function unusedFunction(): number {',
    '  return 2;',
    '}',
    '',
    'export function testedOnly(): number {',
    '  return 3;',
    '}',
    '',
    'export class Store {',
    '  public save(): void {}',
    '  public forgotten(): void {}',
    '  public testHelper(): void {}',
    '  public dispose(): void {}',
    '}',
    '',
  ].join('\n'),
  'app/src/errors.ts': [
    'export class ShapeError extends Error {',
    '  public constructor(public readonly code: string) {',
    '    super(code);',
    '  }',
    '}',
    '',
  ].join('\n'),
  'app/src/lonely.ts': 'export const lonely: number = 1;\n',
  'app/test/library.test.ts': [
    "import { Store, testedOnly } from '../src/library';",
    '',
    'testedOnly();',
    'new Store().testHelper();',
    '',
  ].join('\n'),
  'app/test/helperNobodyUses.ts': 'export const unusedHelper: number = 1;\n',
};

const config = {
  projects: [{ tsconfig: 'app/tsconfig.json', owns: 'app/' }],
  productRoots: ['app/src/index.ts'],
  testRoots: ['app/test/**/*.test.ts'],
  reportedSources: ['app/src/**'],
  testSources: ['app/test/**'],
  keep: {
    exports: { 'app/src/index.ts': ['main'] },
    memberNames: ['dispose'],
    errorClassMembers: true,
  },
};

const roots: string[] = [];

function createApp(): string {
  const root: string = mkdtempSync(join(tmpdir(), 'storyboard-orphans-'));
  roots.push(root);
  for (const [file, text] of Object.entries(appFiles)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}

function runReport(
  exceptions: readonly { readonly target: string; readonly reason: string }[] = [],
): OrphanResult {
  const report = new OrphanReport({
    root: createApp(),
    files: Object.keys(appFiles),
    config,
    exceptions,
  });
  return report.run() as OrphanResult;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('orphan check', () => {
  it('reports what nothing uses and what only the tests use, at file, name and member level', () => {
    const { findings } = runReport();

    expect([...findings].sort((left, right) => (left.target < right.target ? -1 : 1))).toEqual([
      { kind: 'member', target: 'app/src/library.ts#Store.forgotten', verdict: 'none' },
      { kind: 'member', target: 'app/src/library.ts#Store.testHelper', verdict: 'tests' },
      { kind: 'name', target: 'app/src/library.ts#testedOnly', verdict: 'tests' },
      { kind: 'name', target: 'app/src/library.ts#unusedFunction', verdict: 'none' },
      { kind: 'file', target: 'app/src/lonely.ts', verdict: 'none' },
      { kind: 'file', target: 'app/test/helperNobodyUses.ts', verdict: 'none' },
    ]);
  });

  it('keeps the kept exports, the kept member names and the fields of an error class', () => {
    const targets: readonly string[] = runReport().findings.map((finding) => finding.target);

    expect(targets).not.toContain('app/src/index.ts#main');
    expect(targets).not.toContain('app/src/library.ts#Store.dispose');
    expect(targets).not.toContain('app/src/errors.ts#ShapeError.code');
  });

  it('drops an excepted finding and names an exception that matches nothing', () => {
    const { findings, staleExceptions } = runReport([
      { target: 'app/src/library.ts#Store.forgotten', reason: '구조적 타입으로 넘긴다' },
      { target: 'app/src/library.ts#gone', reason: '지운 함수' },
    ]);

    expect(findings.map((finding) => finding.target)).not.toContain(
      'app/src/library.ts#Store.forgotten',
    );
    expect(staleExceptions.map((exception) => exception.target)).toEqual([
      'app/src/library.ts#gone',
    ]);
  });
});
