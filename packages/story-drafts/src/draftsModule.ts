import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IWorkspaceLocator } from '@storyboard/story-host';
import type { MemoryStores } from '@storyboard/story-memory';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import type { ConfigBridge } from '@storyboard/story-settings';
import { DraftHistoryArchiver } from '#drafts/stores/draftHistoryArchiver';
import { DraftRepository } from '#drafts/stores/draftRepository';
import { RevisionPlanRecorder } from '#drafts/stores/revisionPlanRecorder';
import { SceneBatchRepository } from '#drafts/stores/sceneBatchRepository';
import { SceneBreakFormat } from '#drafts/stores/sceneBreakFormat';
import { SceneNarrationResolver } from '#drafts/stores/sceneNarrationResolver';
import { SceneSidebarRepository } from '#drafts/stores/sceneSidebarRepository';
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
