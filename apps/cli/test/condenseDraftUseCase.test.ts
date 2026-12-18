import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CondenseDraftUseCase, type CondenseDraftUseCaseDependencies } from '../../../packages/story-app/src/drafts/condenseDraftUseCase';
import { WorkspaceInitializer } from '../../../packages/story-app/src/workspace/workspaceInitializer';
import { SceneContextReader } from '../../../packages/story-app/src/memory/sceneContextReader';
import { type WorkspaceScenes } from '@storyboard/story-scenes';
import { type WorkspaceCards } from '@storyboard/story-cards';
import { type WorkspaceCaches } from '@storyboard/story-cache';
import { NodeUri } from '@storyboard/story-host-node';
import { NodeFileSystem } from '@storyboard/story-host-node';

import {
  createWorkspaceCaches,
  createWorkspaceCards,
  createWorkspaceScenes,
} from './fixtures/workspaceCacheFixture';
import { writeSceneBundleFromYaml } from './fixtures/sceneBundles';

interface CondenseInput {
  readonly intent?: string;
  readonly facts?: readonly string[];
  readonly characterCards?: readonly string[];
}

let directory: string;
let condenseInputs: CondenseInput[];
let caches: WorkspaceCaches;

const body: string = '하나는 방파제 끝에 서서 편지를 다시 펼쳤다. 바람이 종이를 흔들었다. '.repeat(
  20,
);

function createUseCase(): CondenseDraftUseCase {
  const cards: WorkspaceCards = createWorkspaceCards(caches);
  const scenes: WorkspaceScenes = createWorkspaceScenes(caches);
  const dependencies = {
    scenes,
    sceneContext: new SceneContextReader(new NodeFileSystem(), cards, scenes, undefined as never),
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), show: vi.fn() },
    configBridge: { getMaxCompressionPercent: () => 30 },
    aiGateway: {
      createService: () => ({
        condenseDraft: async (input: CondenseInput) => {
          condenseInputs.push(input);
          return body.slice(0, Math.floor(body.length * 0.9));
        },
      }),
      getTaskProvider: () => 'mock',
    },
  } as unknown as CondenseDraftUseCaseDependencies;

  return new CondenseDraftUseCase(dependencies);
}

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'storyboard-condense-'));
  condenseInputs = [];
  caches = createWorkspaceCaches();
  await new WorkspaceInitializer(new NodeFileSystem(), createWorkspaceCards(caches)).createWorkspace({
    workspaceRoot: NodeUri.file(directory),
    name: '작품',
  });
  await writeSceneBundleFromYaml(
    directory,
    ['type: scene', 'id: 001-pier', 'title: 방파제', 'summary: 하나가 편지를 다시 읽는다.', ''].join(
      '\n',
    ),
  );
});

afterEach(async () => {
  await caches.closeAll();
  rmSync(directory, { recursive: true, force: true });
});

describe('CondenseDraftUseCase', () => {
  it('reads the scene context itself', async () => {
    const result = await createUseCase().execute({
      workspaceRoot: NodeUri.file(directory),
      sceneStem: '001-pier',
      format: 'novel',
      body,
    });

    expect(result.ok).toBe(true);
    expect(condenseInputs[0]?.facts).toBeDefined();
    expect(condenseInputs[0]?.characterCards).toBeDefined();
  });
});
