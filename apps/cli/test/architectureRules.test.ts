import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  getImportPath,
  parseSourceFile,
  refuseEnginePackages,
  // @ts-expect-error -- the architecture scripts are plain JavaScript and ship no types.
} from '../../../scripts/architecture/runner.mjs';

type ImportRule = (
  filePath: string,
  importPath: string,
  statement: unknown,
  report: (message: string) => void,
) => void;

let directory: string;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'storyboard-arch-'));
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function reportsFor(source: string, rule: ImportRule): string[] {
  const filePath: string = join(directory, 'module.ts');
  writeFileSync(filePath, source);
  const reports: string[] = [];

  for (const statement of parseSourceFile(filePath).statements) {
    const importPath: string | undefined = getImportPath(statement);

    if (importPath !== undefined) {
      rule(filePath, importPath, statement, (message: string) => reports.push(message));
    }
  }

  return reports;
}

describe('refuseEnginePackages', () => {
  it('refuses an app that imports an engine package, even for a type', () => {
    const reports: string[] = reportsFor(
      [
        "import { ProjectRepository } from '@storyboard/story-planning';",
        "import type { AiGateway } from '@storyboard/story-ai';",
        '',
      ].join('\n'),
      refuseEnginePackages('CLI'),
    );

    expect(reports).toEqual([
      'CLI imports @storyboard/story-planning; an app imports only story-app, story-format, story-contracts, story-model, the host packages and story-settings',
      'CLI imports @storyboard/story-ai; an app imports only story-app, story-format, story-contracts, story-model, the host packages and story-settings',
    ]);
  });

  it('lets story-app, story-format, story-contracts, story-model, the host packages and story-settings through', () => {
    const reports: string[] = reportsFor(
      [
        "import { StoryboardApplication } from '@storyboard/story-app';",
        "import type { StoryUri } from '@storyboard/story-format';",
        "import type { AiProviderId } from '@storyboard/story-contracts';",
        "import type { IProjectRepository } from '@storyboard/story-model';",
        "import type { IFileSystem } from '@storyboard/story-host';",
        "import { NodeFileSystem } from '@storyboard/story-host-node';",
        "import { ConfigBridge } from '@storyboard/story-settings';",
        '',
      ].join('\n'),
      refuseEnginePackages('CLI'),
    );

    expect(reports).toEqual([]);
  });

  it('refuses the screen RPC contract and the screen packages to an app that has no screens', () => {
    const reports: string[] = reportsFor(
      [
        "import type { StoryboardRequestMethod } from '@storyboard/story-rpc';",
        "import { StoryboardScreens } from '@storyboard/story-ui';",
        "import { ScreenRpcServer } from '@storyboard/story-rpc-host';",
        '',
      ].join('\n'),
      refuseEnginePackages('CLI'),
    );

    expect(reports).toEqual([
      'CLI imports @storyboard/story-rpc; only an app with screens speaks the RPC contract',
      'CLI imports @storyboard/story-ui; only an app with screens draws or answers them',
      'CLI imports @storyboard/story-rpc-host; only an app with screens draws or answers them',
    ]);
  });

  it('lets an app with screens import the RPC contract and the screen packages', () => {
    const reports: string[] = reportsFor(
      [
        "import type { StoryboardRequestMethod } from '@storyboard/story-rpc';",
        "import { StoryboardScreens } from '@storyboard/story-ui';",
        "import { ScreenRpcServer } from '@storyboard/story-rpc-host';",
        '',
      ].join('\n'),
      refuseEnginePackages('Desktop', { canImportRpcContract: true, canImportScreens: true }),
    );

    expect(reports).toEqual([]);
  });
});
