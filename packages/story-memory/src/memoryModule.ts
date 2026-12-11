import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem } from '@storyboard/story-host';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import { ChapterSummaryLedger } from '#memory/stores/chapterSummaryLedger';
import { DraftInputRecord } from '#memory/stores/draftInputRecord';
import { SceneCacheRepository } from '#memory/stores/sceneCacheRepository';
import { SceneContextReader } from '#memory/stores/sceneContextReader';
import { SceneInputHasher } from '#memory/stores/sceneInputHasher';
import { SceneMemoryStores } from '#memory/stores/sceneMemoryStores';
import { StoryLedger } from '#memory/stores/storyLedger';
import type { VoiceSampleSettings } from '@storyboard/story-model';

export interface MemoryStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: SceneStores;
  readonly voiceSamples: VoiceSampleSettings;
}

export interface MemoryStores {
  readonly summaries: ChapterSummaryLedger;
  readonly sceneCache: SceneCacheRepository;
  readonly sceneContext: SceneContextReader;
  readonly storyLedger: StoryLedger;
  readonly sceneInputHasher: SceneInputHasher;
  readonly draftInputRecord: DraftInputRecord;
  readonly sceneMemory: SceneMemoryStores;
}

export function buildMemoryStores(dependencies: MemoryStoresDependencies): MemoryStores {
  const { fileSystem, caches, cards, voiceSamples } = dependencies;
  const scenes: WorkspaceScenes = dependencies.scenes.bundles;
  const summaries: ChapterSummaryLedger = new ChapterSummaryLedger({
    fileSystem,
    caches,
    chapters: dependencies.scenes.chapters,
  });
  const sceneCache: SceneCacheRepository = new SceneCacheRepository(fileSystem);

  return {
    summaries,
    sceneCache,
    sceneContext: new SceneContextReader(fileSystem, cards, scenes, summaries),
    storyLedger: new StoryLedger({ scenes, cards }),
    sceneInputHasher: new SceneInputHasher({ fileSystem, cards, scenes, summaries }),
    draftInputRecord: new DraftInputRecord({ fileSystem, scenes, sceneCache }),
    sceneMemory: new SceneMemoryStores({ fileSystem, cards, scenes, caches, voiceSamples }),
  };
}
