import type {
  CardStores,
  ICardRecommendationRepository,
  ICardSidebarRepository,
  ICardWriterRepository,
  INarratorCardRepository,
  WorkspaceCards,
} from '@storyboard/story-cards';
import type {
  CardFactReader,
  ChapterOutlineStore,
  IChapterOutlineStore,
  ISceneRenumberer,
  ISceneRepository,
  SceneStores,
  WorkspaceScenes,
} from '@storyboard/story-scenes';
import type {
  ChapterSummaryLedger,
  DraftInputRecord,
  IChapterSummaryLedger,
  IChapterSummaryRepository,
  ISceneCacheRepository,
  ISceneMemoryStores,
  MemoryStores,
  SceneCacheRepository,
  SceneContextReader,
  SceneInputHasher,
  StoryLedger,
} from '@storyboard/story-memory';
import type {
  DraftStores,
  IDraftRepository,
  ISceneBatchRepository,
  ISceneSidebarRepository,
} from '@storyboard/story-drafts';
import { InterviewRepository, type IInterviewRepository } from '@storyboard/story-interviews';
import {
  ManuscriptAssemblyRepository,
  type IManuscriptAssemblyRepository,
  type IManuscriptExportRepository,
  type IManuscriptReviewRepository,
} from '@storyboard/story-manuscript';
import {
  NoteAbsorbRepository,
  NoteSourceProvider,
  type INoteAbsorbRepository,
  type INoteSourceProvider,
  type NoteHttpFetch,
} from '@storyboard/story-notes';
import {
  NovelReviewRepository,
  NovelRunStateRepository,
  type INovelReviewRepository,
  type INovelRunStateRepository,
} from '@storyboard/story-engine';
import type {
  INovelOutlineRepository,
  IOutlineRepository,
  IProjectRepository,
  ISceneSeedRepository,
  IStoryFeatureRepository,
  PlanningStores,
} from '@storyboard/story-planning';
import { type IWorkspaceStores } from '@storyboard/story-cache';
import { type IFileSystem } from '@storyboard/story-host';
import { type WorkspaceCaches } from '@storyboard/story-cache';
import type { SecretStore } from '@storyboard/story-settings';

export interface WorkspaceRepositories {
  readonly drafts: IDraftRepository;
  readonly scenes: ISceneRepository;
  readonly sceneBatches: ISceneBatchRepository;
  readonly sceneSeeds: ISceneSeedRepository;
  readonly sceneCache: ISceneCacheRepository;
  readonly sceneSidebar: ISceneSidebarRepository;
  readonly sceneContext: SceneContextReader;
  readonly storyLedger: StoryLedger;
  readonly sceneInputHasher: SceneInputHasher;
  readonly sceneRenumberer: ISceneRenumberer;
  readonly chapterOutlines: IChapterOutlineStore;
  readonly chapterSummaryLedger: IChapterSummaryLedger;
  readonly draftInputRecord: DraftInputRecord;
  readonly sceneMemory: ISceneMemoryStores;
  readonly workspaceStores: IWorkspaceStores;
  readonly project: IProjectRepository;
  readonly outline: IOutlineRepository;
  readonly novelOutline: INovelOutlineRepository;
  readonly novelRunState: INovelRunStateRepository;
  readonly novelReviews: INovelReviewRepository;
  readonly manuscriptAssembly: IManuscriptAssemblyRepository;
  readonly chapterSummaries: IChapterSummaryRepository;
  readonly manuscriptExport: IManuscriptExportRepository;
  readonly manuscriptReview: IManuscriptReviewRepository;
  readonly cardWriter: ICardWriterRepository;
  readonly cardRecommendations: ICardRecommendationRepository;
  readonly cardSidebar: ICardSidebarRepository;
  readonly narratorCards: INarratorCardRepository;
  readonly storyFeatures: IStoryFeatureRepository;
  readonly noteAbsorb: INoteAbsorbRepository;
  readonly noteSources: INoteSourceProvider;
  readonly interviews: IInterviewRepository;
}

export interface WorkspaceRepositoryDependencies {
  readonly fileSystem: IFileSystem;
  readonly secretStore: SecretStore;
  readonly caches: WorkspaceCaches;
  readonly cardStores: CardStores;
  readonly sceneStores: SceneStores;
  readonly planningStores: PlanningStores;
  readonly memoryStores: MemoryStores;
  readonly draftStores: DraftStores;
  readonly workspaceStores: IWorkspaceStores;
  readonly fetch: NoteHttpFetch;
}

export function buildWorkspaceRepositories(
  dependencies: WorkspaceRepositoryDependencies,
): WorkspaceRepositories {
  const {
    fileSystem,
    secretStore,
    caches,
    cardStores,
    sceneStores,
    planningStores,
    memoryStores,
    draftStores,
    fetch,
  } = dependencies;
  const cards: WorkspaceCards = cardStores.bundles;
  const scenes: WorkspaceScenes = sceneStores.bundles;
  const chapters: ChapterOutlineStore = sceneStores.chapters;
  const cardFacts: CardFactReader = sceneStores.cardFacts;
  const summaries: ChapterSummaryLedger = memoryStores.summaries;
  const manuscriptAssembly: ManuscriptAssemblyRepository = new ManuscriptAssemblyRepository(
    fileSystem,
    cardFacts,
    chapters,
    summaries,
  );

  const sceneCache: SceneCacheRepository = memoryStores.sceneCache;

  return {
    drafts: draftStores.drafts,
    scenes,
    sceneBatches: draftStores.sceneBatches,
    sceneSeeds: planningStores.sceneSeeds,
    sceneCache,
    sceneSidebar: draftStores.sceneSidebar,
    sceneContext: memoryStores.sceneContext,
    storyLedger: memoryStores.storyLedger,
    sceneInputHasher: memoryStores.sceneInputHasher,
    sceneRenumberer: sceneStores.renumberer,
    chapterOutlines: chapters,
    chapterSummaryLedger: summaries,
    draftInputRecord: memoryStores.draftInputRecord,
    sceneMemory: memoryStores.sceneMemory,
    workspaceStores: dependencies.workspaceStores,
    project: planningStores.project,
    outline: planningStores.outline,
    novelOutline: planningStores.outline,
    novelRunState: new NovelRunStateRepository(fileSystem, caches),
    novelReviews: new NovelReviewRepository(fileSystem, cardFacts, summaries),
    manuscriptAssembly,
    chapterSummaries: manuscriptAssembly,
    manuscriptExport: manuscriptAssembly,
    manuscriptReview: manuscriptAssembly,
    cardWriter: cardStores.writer,
    cardRecommendations: sceneStores.cardRecommendations,
    cardSidebar: cardStores.sidebar,
    narratorCards: cardStores.narrators,
    storyFeatures: planningStores.storyFeatures,
    noteAbsorb: new NoteAbsorbRepository(fileSystem, cards, scenes, caches),
    noteSources: new NoteSourceProvider({ fileSystem, secretStore, fetch }),
    interviews: new InterviewRepository({ caches, cards }),
  };
}
