import {
  CardCollectRepository,
  CardSidebarRepository,
  CardWriterRepository,
  NarratorCardRepository,
  type ICardCollectRepository,
  type ICardRecommendationRepository,
  type ICardSidebarRepository,
  type ICardWriterRepository,
  type INarratorCardRepository,
  type WorkspaceCards,
} from '@storyboard/story-cards';
import {
  CardFactReader,
  CardRecommendationRepository,
  ChapterOutlineStore,
  DraftInputRecord,
  DraftRepository,
  InterviewRepository,
  ManuscriptAssemblyRepository,
  NoteAbsorbRepository,
  NoteSourceProvider,
  NovelReviewRepository,
  NovelRunStateRepository,
  OutlineRepository,
  ProjectRepository,
  SceneBatchRepository,
  SceneCacheRepository,
  SceneContextReader,
  SceneInputHasher,
  SceneMemoryStores,
  SceneRenumberer,
  SceneSeedRepository,
  SceneSidebarRepository,
  StoryFeatureRepository,
  StoryLedger,
  WorkspaceStores,
  type ChapterSummaryLedger,
  type IChapterOutlineStore,
  type IChapterSummaryLedger,
  type IChapterSummaryRepository,
  type IDraftRepository,
  type IInterviewRepository,
  type IManuscriptAssemblyRepository,
  type IManuscriptExportRepository,
  type IManuscriptReviewRepository,
  type INoteAbsorbRepository,
  type INoteSourceProvider,
  type INovelOutlineRepository,
  type INovelReviewRepository,
  type INovelRunStateRepository,
  type IOutlineRepository,
  type IProjectRepository,
  type ISceneBatchRepository,
  type ISceneCacheRepository,
  type ISceneMemoryStores,
  type ISceneRenumberer,
  type ISceneRepository,
  type ISceneSeedRepository,
  type ISceneSidebarRepository,
  type IStoryFeatureRepository,
  type NoteHttpFetch,
  type WorkspaceScenes,
} from '@storyboard/story-engine';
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
  readonly cardCollect: ICardCollectRepository;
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
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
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
    cards,
    scenes,
    summaries,
    fetch,
  } = dependencies;
  const chapters: ChapterOutlineStore = new ChapterOutlineStore({
    fileSystem,
    scenes,
    caches,
  });
  const outline: OutlineRepository = new OutlineRepository(fileSystem, cards, chapters);
  const cardFacts: CardFactReader = new CardFactReader({ cards, scenes });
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
    sceneSeeds: new SceneSeedRepository(scenes),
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
    sceneRenumberer: new SceneRenumberer({ fileSystem, caches, scenes }),
    chapterOutlines: chapters,
    chapterSummaryLedger: summaries,
    draftInputRecord: new DraftInputRecord({ fileSystem, scenes, sceneCache }),
    sceneMemory: new SceneMemoryStores({ fileSystem, cards, scenes, caches }),
    workspaceStores: new WorkspaceStores({ fileSystem, caches }),
    project: new ProjectRepository(fileSystem),
    outline,
    novelOutline: outline,
    novelRunState: new NovelRunStateRepository(fileSystem, caches),
    novelReviews: new NovelReviewRepository(fileSystem, cardFacts, summaries),
    manuscriptAssembly,
    chapterSummaries: manuscriptAssembly,
    manuscriptExport: manuscriptAssembly,
    manuscriptReview: manuscriptAssembly,
    cardWriter: new CardWriterRepository(fileSystem, cards),
    cardCollect: new CardCollectRepository(fileSystem, cards),
    cardRecommendations: new CardRecommendationRepository(fileSystem, cards, scenes),
    cardSidebar: new CardSidebarRepository(cards),
    narratorCards: new NarratorCardRepository(cards),
    storyFeatures: new StoryFeatureRepository(fileSystem, cards, scenes, cardFacts),
    noteAbsorb: new NoteAbsorbRepository(fileSystem, cards, scenes, caches),
    noteSources: new NoteSourceProvider({ fileSystem, secretStore, fetch }),
    interviews: new InterviewRepository({ caches, cards }),
  };
}
