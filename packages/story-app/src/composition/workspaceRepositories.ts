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
import {
  DraftInputRecord,
  SceneCacheRepository,
  SceneContextReader,
  SceneInputHasher,
  SceneMemoryStores,
  StoryLedger,
  type ChapterSummaryLedger,
  type IChapterSummaryLedger,
  type IChapterSummaryRepository,
  type ISceneCacheRepository,
  type ISceneMemoryStores,
} from '@storyboard/story-memory';
import {
  DraftRepository,
  InterviewRepository,
  ManuscriptAssemblyRepository,
  NoteAbsorbRepository,
  NoteSourceProvider,
  NovelReviewRepository,
  NovelRunStateRepository,
  SceneBatchRepository,
  SceneSidebarRepository,
  WorkspaceStores,
  type IDraftRepository,
  type IInterviewRepository,
  type IManuscriptAssemblyRepository,
  type IManuscriptExportRepository,
  type IManuscriptReviewRepository,
  type INoteAbsorbRepository,
  type INoteSourceProvider,
  type INovelReviewRepository,
  type INovelRunStateRepository,
  type ISceneBatchRepository,
  type ISceneSidebarRepository,
  type NoteHttpFetch,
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
import { type IFileSystem, type IWorkspaceLocator } from '@storyboard/story-host';
import { type WorkspaceCaches } from '@storyboard/story-cache';
import type { ConfigBridge, SecretStore } from '@storyboard/story-settings';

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
  readonly workspaceLocator: IWorkspaceLocator;
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
  readonly caches: WorkspaceCaches;
  readonly cardStores: CardStores;
  readonly sceneStores: SceneStores;
  readonly planningStores: PlanningStores;
  readonly summaries: ChapterSummaryLedger;
  readonly fetch: NoteHttpFetch;
}

export function buildWorkspaceRepositories(
  dependencies: WorkspaceRepositoryDependencies,
): WorkspaceRepositories {
  const {
    fileSystem,
    workspaceLocator,
    configBridge,
    secretStore,
    caches,
    cardStores,
    sceneStores,
    planningStores,
    summaries,
    fetch,
  } = dependencies;
  const cards: WorkspaceCards = cardStores.bundles;
  const scenes: WorkspaceScenes = sceneStores.bundles;
  const chapters: ChapterOutlineStore = sceneStores.chapters;
  const cardFacts: CardFactReader = sceneStores.cardFacts;
  const manuscriptAssembly: ManuscriptAssemblyRepository = new ManuscriptAssemblyRepository(
    fileSystem,
    cardFacts,
    chapters,
    summaries,
  );

  const sceneCache: SceneCacheRepository = new SceneCacheRepository(fileSystem);

  return {
    drafts: new DraftRepository(fileSystem),
    scenes,
    sceneBatches: new SceneBatchRepository(fileSystem, workspaceLocator, scenes),
    sceneSeeds: planningStores.sceneSeeds,
    sceneCache,
    sceneSidebar: new SceneSidebarRepository({
      fileSystem,
      scenes,
      cards,
      summaries,
      sceneCache,
      configBridge,
    }),
    sceneContext: new SceneContextReader(fileSystem, cards, scenes, summaries),
    storyLedger: new StoryLedger({ scenes, cards }),
    sceneInputHasher: new SceneInputHasher({ fileSystem, cards, scenes, summaries }),
    sceneRenumberer: sceneStores.renumberer,
    chapterOutlines: chapters,
    chapterSummaryLedger: summaries,
    draftInputRecord: new DraftInputRecord({ fileSystem, scenes, sceneCache }),
    sceneMemory: new SceneMemoryStores({ fileSystem, cards, scenes, caches }),
    workspaceStores: new WorkspaceStores({ fileSystem, caches }),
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
