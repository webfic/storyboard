import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IWorkspaceLocator } from '@storyboard/story-host';
import type { MemoryStores } from '#app/composition/memoryStores';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { SceneStores } from '#app/composition/sceneStores';
import type { ConfigBridge } from '@storyboard/story-settings';
import {
  DraftHistoryArchiver,
  DraftRepository,
  RevisionPlanRecorder,
  SceneBatchRepository,
  SceneBreakFormat,
  SceneNarrationResolver,
} from '@storyboard/story-drafts';
import { SceneSidebarRepository } from '#app/drafts/sceneSidebarRepository';
import type { INarratorCardRepository } from '@storyboard/story-model';

export interface DraftStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly cards: WorkspaceCards;
  readonly narratorCards: INarratorCardRepository;
  readonly scenes: SceneStores;
  readonly memory: MemoryStores;
}

export interface DraftStores {
  readonly drafts: DraftRepository;
  readonly sceneBatches: SceneBatchRepository;
  readonly sceneSidebar: SceneSidebarRepository;
  readonly sceneNarration: SceneNarrationResolver;
  readonly sceneBreakFormat: SceneBreakFormat;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
}

export function buildDraftStores(dependencies: DraftStoresDependencies): DraftStores {
  const { fileSystem, workspaceLocator, caches, configBridge, cards, memory } = dependencies;
  const scenes: WorkspaceScenes = dependencies.scenes.bundles;

  return {
    drafts: new DraftRepository(fileSystem),
    sceneBatches: new SceneBatchRepository(fileSystem, workspaceLocator, scenes),
    sceneSidebar: new SceneSidebarRepository({
      fileSystem,
      scenes,
      cards,
      summaries: memory.summaries,
      sceneCache: memory.sceneCache,
      configBridge,
    }),
    sceneNarration: new SceneNarrationResolver({
      scenes,
      chapterOutlines: dependencies.scenes.chapters,
      narratorCards: dependencies.narratorCards,
    }),
    sceneBreakFormat: new SceneBreakFormat({ configBridge }),
    revisionPlanRecorder: new RevisionPlanRecorder({ fileSystem, caches }),
    draftHistoryArchiver: new DraftHistoryArchiver({ scenes, fileSystem }),
  };
}
