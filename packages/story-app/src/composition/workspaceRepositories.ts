import {
  CardCollectRepository,
  CardFactReader,
  CardRecommendationRepository,
  CardSidebarRepository,
  CardWriterRepository,
  ChapterOutlineStore,
  DraftRepository,
  InterviewRepository,
  ManuscriptAssemblyRepository,
  NarratorCardRepository,
  NoteAbsorbRepository,
  NoteSourceProvider,
  NovelReviewRepository,
  NovelRunStateRepository,
  OutlineRepository,
  ProjectRepository,
  SceneBatchRepository,
  SceneCacheRepository,
  SceneRepository,
  SceneSeedRepository,
  SceneSidebarRepository,
  StoryFeatureRepository,
  type HostAdapters,
  type NoteHttpFetch,
  type WorkspaceRepositories,
} from '@storyboard/story-engine';

export function buildWorkspaceRepositories(
  host: HostAdapters,
  fetch: NoteHttpFetch,
): WorkspaceRepositories {
  const { fileSystem, workspaceLocator } = host;
  const chapters: ChapterOutlineStore = new ChapterOutlineStore({
    fileSystem,
    scenes: host.scenes,
    caches: host.caches,
  });
  const outline: OutlineRepository = new OutlineRepository(fileSystem, host.cards, chapters);
  const cardFacts: CardFactReader = new CardFactReader({ cards: host.cards, scenes: host.scenes });
  const manuscriptAssembly: ManuscriptAssemblyRepository = new ManuscriptAssemblyRepository(
    fileSystem,
    cardFacts,
    chapters,
    host.summaries,
  );

  const sceneCache: SceneCacheRepository = new SceneCacheRepository(fileSystem);

  return {
    drafts: new DraftRepository(fileSystem),
    scenes: new SceneRepository(host.scenes),
    sceneBatches: new SceneBatchRepository(fileSystem, workspaceLocator, host.scenes),
    sceneSeeds: new SceneSeedRepository(host.scenes),
    sceneCache,
    sceneSidebar: new SceneSidebarRepository({
      fileSystem,
      scenes: host.scenes,
      cards: host.cards,
      summaries: host.summaries,
      sceneCache,
      configBridge: host.configBridge,
    }),
    project: new ProjectRepository(fileSystem),
    outline,
    novelOutline: outline,
    novelRunState: new NovelRunStateRepository(fileSystem, host.caches),
    novelReviews: new NovelReviewRepository(fileSystem, cardFacts, host.summaries),
    manuscriptAssembly,
    chapterSummaries: manuscriptAssembly,
    manuscriptExport: manuscriptAssembly,
    manuscriptReview: manuscriptAssembly,
    cardWriter: new CardWriterRepository(fileSystem, host.cards),
    cardCollect: new CardCollectRepository(fileSystem, host.cards),
    cardRecommendations: new CardRecommendationRepository(fileSystem, host.cards, host.scenes),
    cardSidebar: new CardSidebarRepository(host.cards),
    narratorCards: new NarratorCardRepository(host.cards),
    storyFeatures: new StoryFeatureRepository(fileSystem, host.cards, host.scenes, cardFacts),
    noteAbsorb: new NoteAbsorbRepository(fileSystem, host.cards, host.scenes, host.caches),
    noteSources: new NoteSourceProvider({ fileSystem, secretStore: host.secretStore, fetch }),
    interviews: new InterviewRepository({ caches: host.caches, cards: host.cards }),
  };
}
