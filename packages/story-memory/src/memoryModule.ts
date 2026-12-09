import type { AiGateway } from '@storyboard/story-ai';
import type { WorkspaceCaches } from '@storyboard/story-cache';
import type { WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { IProjectRepository } from '@storyboard/story-planning';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import { MemoryManager } from '#memory/memoryManager';
import type { IChapterDraftSource } from '#memory/ports/chapterDraftSource';
import type { IChapterSummaryRepository } from '#memory/ports/memoryRepositories';
import type { ISceneBreakFormat } from '#memory/ports/sceneBreakFormat';
import type { VoiceSampleSettings } from '#memory/rules/dialogueCorpus';
import { ChapterSummaryLedger } from '#memory/stores/chapterSummaryLedger';
import { DraftInputRecord } from '#memory/stores/draftInputRecord';
import { SceneCacheRepository } from '#memory/stores/sceneCacheRepository';
import { SceneContextReader } from '#memory/stores/sceneContextReader';
import { SceneInputHasher } from '#memory/stores/sceneInputHasher';
import { SceneMemoryStores } from '#memory/stores/sceneMemoryStores';
import { StoryLedger } from '#memory/stores/storyLedger';
import { ChapterSummaryRefresher } from '#memory/useCases/chapterSummaryRefresher';
import { SummarizeChaptersUseCase } from '#memory/useCases/summarizeChaptersUseCase';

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

export interface MemoryModuleDependencies {
  readonly stores: MemoryStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly scenes: SceneStores;
  readonly project: IProjectRepository;
  readonly chapterSummaries: IChapterSummaryRepository;
  readonly chapterDrafts: IChapterDraftSource;
  readonly sceneBreakFormat: ISceneBreakFormat;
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

export function buildMemoryModule(dependencies: MemoryModuleDependencies): MemoryManager {
  const { stores, fileSystem, logger, aiGateway, scenes, chapterSummaries } = dependencies;
  const summarizeChaptersUseCase: SummarizeChaptersUseCase = new SummarizeChaptersUseCase({
    logger,
    aiGateway,
    chapterSummaries,
  });

  return new MemoryManager({
    fileSystem,
    scenes: scenes.bundles,
    chapterOutlines: scenes.chapters,
    project: dependencies.project,
    storyLedger: stores.storyLedger,
    sceneInputHasher: stores.sceneInputHasher,
    sceneContext: stores.sceneContext,
    chapterSummaryLedger: stores.summaries,
    chapterDrafts: dependencies.chapterDrafts,
    sceneBreakFormat: dependencies.sceneBreakFormat,
    summarizeChaptersUseCase,
    chapterSummaryRefresher: new ChapterSummaryRefresher({
      chapterSummaries,
      summarizer: summarizeChaptersUseCase,
    }),
  });
}
