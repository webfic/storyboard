import type { WorkspaceCaches } from '@storyboard/story-cache';
import { BackgroundFactConflictStore, type WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem } from '@storyboard/story-host';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { SceneStores } from '#app/composition/sceneStores';
import {
  ChapterSummaryLedger,
  DraftInputRecord,
  SceneCacheRepository,
  SceneMemoryStores,
  StoryLedger,
} from '@storyboard/story-memory';
import { SceneContextReader } from '#app/memory/sceneContextReader';
import { SceneInputHasher } from '#app/memory/sceneInputHasher';
import { SceneChronologyTeller } from '#app/chronology/sceneChronologyTeller';
import { ChronologyRepository } from '@storyboard/story-chronology';
import type { IProjectRepository, VoiceSampleSettings } from '@storyboard/story-model';

export interface MemoryStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: SceneStores;
  readonly project: IProjectRepository;
  readonly voiceSamples: VoiceSampleSettings;
}

export interface MemoryStores {
  readonly summaries: ChapterSummaryLedger;
  readonly sceneCache: SceneCacheRepository;
  readonly sceneContext: SceneContextReader;
  readonly storyLedger: StoryLedger;
  readonly sceneInputHasher: SceneInputHasher;
  readonly chronologyTeller: SceneChronologyTeller;
  readonly draftInputRecord: DraftInputRecord;
  readonly sceneMemory: SceneMemoryStores;
}

export function buildMemoryStores(dependencies: MemoryStoresDependencies): MemoryStores {
  const { fileSystem, caches, cards, voiceSamples } = dependencies;
  const scenes: WorkspaceScenes = dependencies.scenes.bundles;
  const summaries: ChapterSummaryLedger = new ChapterSummaryLedger({
    caches,
    chapters: dependencies.scenes.chapters,
    project: dependencies.project,
  });
  const sceneCache: SceneCacheRepository = new SceneCacheRepository(fileSystem);

  return {
    summaries,
    sceneCache,
    sceneContext: new SceneContextReader(fileSystem, cards, scenes, summaries),
    storyLedger: new StoryLedger({ scenes, cards }),
    sceneInputHasher: new SceneInputHasher({ fileSystem, cards, scenes, summaries }),
    chronologyTeller: new SceneChronologyTeller({ chronology: new ChronologyRepository(fileSystem), scenes, cards }),
    draftInputRecord: new DraftInputRecord({ fileSystem, scenes, sceneCache }),
    sceneMemory: new SceneMemoryStores({
      fileSystem,
      cards,
      scenes,
      voiceSamples,
      openBackgroundFactConflicts: (workspaceRoot) =>
        new BackgroundFactConflictStore(caches, workspaceRoot),
    }),
  };
}
