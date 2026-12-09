import {
  AiGateway,
  GenerationTraceRecorder,
  UsageLedgerRecorder,
  UsageMeter,
} from '@storyboard/story-ai';
import {
  ChapterOutlineStore,
  ChapterSummaryLedger,
  SceneRunReporter,
  BeatLocator,
  SceneNarrationResolver,
  WorkspaceCards,
  WorkspaceRunLocks,
  WorkspaceScenes,
  type NoteHttpFetch,
  type ICardSidebarRepository,
  type INarratorCardRepository,
  type INovelRunStateRepository,
  type INovelOutlineRepository,
  type IChapterOutlineStore,
  type IChapterSummaryLedger,
  type IDraftRepository,
  type IProjectRepository,
  type SceneContextReader,
  type SceneInputHasher,
  type ISceneSidebarRepository,
  type StoryLedger,
} from '@storyboard/story-engine';
import { buildCacheModule, type WorkspaceCaches } from '@storyboard/story-cache';
import {
  type IFileSystem,
  type ISqlDatabaseHost,
  type IStoryboardLogger,
  type IUsageSink,
  type IWorkspaceLocator,
} from '@storyboard/story-host';
import { type WorkspaceRunLockOwner } from '@storyboard/story-model';
import {
  applyPromptTuningOverrides,
  createAiProviderRegistry,
  type AiProviderRegistry,
} from '@storyboard/story-ai';
import {
  buildSettingsModule,
  type ConfigBridge,
  type SecretStore,
  type SettingsManager,
} from '@storyboard/story-settings';
import { CardManager } from '#app/managers/cardManager';
import { DraftManager } from '#app/managers/draftManager';
import { ManuscriptManager } from '#app/managers/manuscriptManager';
import { NoteManager } from '#app/managers/noteManager';
import { InterviewManager } from '#app/managers/interviewManager';
import { ProjectManager } from '#app/managers/projectManager';
import { WorkspaceManager } from '#app/managers/workspaceManager';
import { NovelManager } from '#app/managers/novelManager';
import { StudioManager } from '#app/managers/studioManager';
import { RunGate } from '#app/runGate';
import { describeParameters, type ParameterReport } from '#app/parameterRegistry';
import { emptyRunParameters, type RunParameters } from '#app/runParameters';
import { loadResourceOverrides, type ResourceOverrideReport } from '#app/resourceOverrides';
import { describeWorkspaceStatus, type WorkspaceStatus } from '#app/workspaceStatus';
import { buildCardServices, type CardServices } from '#app/composition/cardServices';
import { buildDraftServices, type DraftServices } from '#app/composition/draftServices';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import { buildInterviewServices, type InterviewServices } from '#app/composition/interviewServices';
import { buildManuscriptServices, type ManuscriptServices } from '#app/composition/manuscriptServices';
import { buildNoteServices, type NoteServices } from '#app/composition/noteServices';
import { buildNovelServices, type NovelServices } from '#app/composition/novelServices';
import { buildStudioServices, type StudioServices } from '#app/composition/studioServices';
import {
  buildWorkspaceRepositories,
  type WorkspaceRepositories,
} from '#app/composition/workspaceRepositories';
import type { StoryUri } from '@storyboard/story-model';

export interface StoryboardApplicationDependencies {
  readonly fileSystem: IFileSystem;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly logger: IStoryboardLogger;
  readonly secretStore: SecretStore;
  readonly configBridge: ConfigBridge;
  readonly sqlDatabaseHost: ISqlDatabaseHost;
  readonly usageObserver?: IUsageSink;
  readonly resourceRoots?: readonly StoryUri[];
  readonly runParameters?: RunParameters;
  readonly fetch?: NoteHttpFetch;
}

export interface StoryboardApplicationOptions {
  readonly generator: string;
  readonly lockOwner: WorkspaceRunLockOwner;
}

interface EngineGraph
  extends ManuscriptServices,
    DraftServices,
    NovelServices,
    CardServices,
    NoteServices,
    InterviewServices,
    StudioServices {
  readonly aiGateway: AiGateway;
  readonly aiProviderRegistry: AiProviderRegistry;
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly summaries: ChapterSummaryLedger;
  readonly runLocks: WorkspaceRunLocks;
  readonly usageLedger: UsageLedgerRecorder;
  readonly usageMeter: UsageMeter;
  readonly sceneRunReporter: SceneRunReporter;
  readonly cardSidebarRepository: ICardSidebarRepository;
  readonly narratorCardRepository: INarratorCardRepository;
  readonly novelRunStateRepository: INovelRunStateRepository;
  readonly novelOutline: INovelOutlineRepository;
  readonly sceneSidebarRepository: ISceneSidebarRepository;
  readonly sceneContext: SceneContextReader;
  readonly storyLedger: StoryLedger;
  readonly sceneInputHasher: SceneInputHasher;
  readonly sceneNarration: SceneNarrationResolver;
  readonly chapterOutlines: IChapterOutlineStore;
  readonly chapterSummaryLedger: IChapterSummaryLedger;
  readonly projectRepository: IProjectRepository;
  readonly draftRepository: IDraftRepository;
}

export class StoryboardApplication {
  public readonly drafts: DraftManager;
  public readonly manuscript: ManuscriptManager;
  public readonly cards: CardManager;
  public readonly novel: NovelManager;
  public readonly studio: StudioManager;
  public readonly notes: NoteManager;
  public readonly interviews: InterviewManager;
  public readonly project: ProjectManager;
  public readonly workspace: WorkspaceManager;
  public readonly runGate: RunGate;
  private readonly resourceRoots: readonly StoryUri[];
  private readonly runParameters: RunParameters;
  public readonly aiGateway: AiGateway;
  public readonly aiProviderRegistry: AiProviderRegistry;
  public readonly settings: SettingsManager;
  public readonly logger: IStoryboardLogger;
  public readonly fileSystem: IFileSystem;
  public readonly usageMeter: UsageMeter;
  public readonly usageLedger: UsageLedgerRecorder;
  private readonly caches: WorkspaceCaches;
  public constructor(
    dependencies: StoryboardApplicationDependencies,
    options: StoryboardApplicationOptions,
  ) {
    const services: EngineGraph = buildServices(dependencies, options);

    this.drafts = new DraftManager(services);
    this.manuscript = new ManuscriptManager(services);
    this.cards = new CardManager(services);
    this.novel = new NovelManager(services);
    this.studio = new StudioManager(services);
    this.notes = new NoteManager(services);
    this.interviews = new InterviewManager(services);
    this.project = new ProjectManager(services);
    this.runGate = new RunGate({ runLocks: services.runLocks, owner: options.lockOwner });
    this.resourceRoots = dependencies.resourceRoots ?? [];
    this.runParameters = dependencies.runParameters ?? emptyRunParameters;
    applyPromptTuningOverrides(this.runParameters.promptConfigs);
    this.workspace = new WorkspaceManager({
      fileSystem: services.fileSystem,
      cards: services.cards,
      scenes: services.scenes,
      caches: services.caches,
      storyLedger: services.storyLedger,
      sceneInputHasher: services.sceneInputHasher,
      chapterOutlines: services.chapterOutlines,
      chapterSummaryLedger: services.chapterSummaryLedger,
      projectRepository: services.projectRepository,
      draftRepository: services.draftRepository,
      configBridge: services.configBridge,
      resourceRoots: this.resourceRoots,
      runGate: this.runGate,
      logger: services.logger,
    });
    this.aiGateway = services.aiGateway;
    this.aiProviderRegistry = services.aiProviderRegistry;
    this.settings = buildSettingsModule({
      configBridge: services.configBridge,
      secretStore: services.secretStore,
    });
    this.logger = services.logger;
    this.fileSystem = services.fileSystem;
    this.usageMeter = services.usageMeter;
    this.usageLedger = services.usageLedger;
    this.caches = services.caches;
  }

  public loadResourceOverrides(): Promise<ResourceOverrideReport> {
    return loadResourceOverrides(this.fileSystem, this.resourceRoots);
  }

  public async describeParameters(): Promise<ParameterReport> {
    const resources: ResourceOverrideReport = await this.loadResourceOverrides();

    return describeParameters({
      configBridge: this.settings.reader,
      resources,
      roots: this.resourceRoots,
      runParameters: this.runParameters,
    });
  }

  public describeWorkspace(workspaceRoot: StoryUri): Promise<WorkspaceStatus> {
    return describeWorkspaceStatus({
      workspaceRoot,
      fileSystem: this.fileSystem,
      drafts: this.drafts,
      cards: this.cards,
      project: this.project,
      interviews: this.interviews,
      manuscript: this.manuscript,
      notes: this.notes,
    });
  }

  public async dispose(): Promise<void> {
    this.usageLedger.dispose();
    await this.caches.closeAll();
  }
}

function buildServices(
  dependencies: StoryboardApplicationDependencies,
  options: StoryboardApplicationOptions,
): EngineGraph {
  const foundation: EngineFoundation = buildEngineFoundation(dependencies, options);
  const { repositories } = foundation;
  const manuscript: ManuscriptServices = buildManuscriptServices(foundation);
  const drafts: DraftServices = buildDraftServices(foundation, { manuscript });

  return {
    aiGateway: foundation.aiGateway,
    aiProviderRegistry: foundation.providerRegistry,
    configBridge: foundation.configBridge,
    secretStore: foundation.secretStore,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    caches: foundation.caches,
    cards: foundation.cards,
    scenes: foundation.scenes,
    summaries: foundation.summaries,
    runLocks: foundation.runLocks,
    usageLedger: foundation.usageLedger,
    usageMeter: foundation.usageMeter,
    sceneRunReporter: foundation.sceneRunReporter,
    cardSidebarRepository: repositories.cardSidebar,
    narratorCardRepository: repositories.narratorCards,
    novelRunStateRepository: repositories.novelRunState,
    novelOutline: repositories.novelOutline,
    sceneSidebarRepository: repositories.sceneSidebar,
    sceneContext: repositories.sceneContext,
    storyLedger: repositories.storyLedger,
    sceneInputHasher: repositories.sceneInputHasher,
    sceneNarration: foundation.sceneNarration,
    chapterOutlines: repositories.chapterOutlines,
    chapterSummaryLedger: repositories.chapterSummaryLedger,
    projectRepository: repositories.project,
    draftRepository: repositories.drafts,
    ...manuscript,
    ...drafts,
    ...buildNovelServices(foundation, { manuscript, drafts }),
    ...buildCardServices(foundation),
    ...buildNoteServices(foundation),
    ...buildInterviewServices(foundation),
    ...buildStudioServices(foundation, { drafts }),
  };
}

function buildEngineFoundation(
  dependencies: StoryboardApplicationDependencies,
  options: StoryboardApplicationOptions,
): EngineFoundation {
  const { fileSystem, workspaceLocator, logger, secretStore, configBridge } = dependencies;
  const { generator } = options;

  const aiProviderRegistry: AiProviderRegistry = createAiProviderRegistry({
    secretStore,
    configBridge,
    requireConfiguredProvider: true,
    onRiskWarning: (message) => logger.warn(message),
  });
  const caches: WorkspaceCaches = buildCacheModule({
    sqlDatabaseHost: dependencies.sqlDatabaseHost,
    fileSystem,
  });
  const runLocks: WorkspaceRunLocks = new WorkspaceRunLocks({ caches });
  const cards: WorkspaceCards = new WorkspaceCards({ fileSystem, caches, logger });
  const scenes: WorkspaceScenes = new WorkspaceScenes({ fileSystem, caches, cards });
  const summaries: ChapterSummaryLedger = new ChapterSummaryLedger({
    fileSystem,
    caches,
    chapters: new ChapterOutlineStore({ fileSystem, scenes, caches }),
  });
  const usageLedger: UsageLedgerRecorder = new UsageLedgerRecorder({ caches });
  const usageMeter: UsageMeter = new UsageMeter();
  const usageSink: IUsageSink = usageMeter.wrap(
    recordUsageWithoutFailingPaidGeneration([usageLedger, dependencies.usageObserver], logger),
  );
  const traceRecorder: GenerationTraceRecorder = new GenerationTraceRecorder({
    fileSystem,
    logger,
    isEnabled: () => configBridge.isTraceEnabled(),
    keepRunCount: () => configBridge.getTraceKeepRuns(),
    isFinalBeatCheckEnabled: () => configBridge.isTraceFinalBeatCheckEnabled(),
  });
  const aiGateway: AiGateway = new AiGateway(aiProviderRegistry, usageSink, logger, traceRecorder);

  const sceneRunReporter: SceneRunReporter = new SceneRunReporter({
    usageMeter,
    fileSystem,
    configBridge,
    beatLocator: new BeatLocator({ logger, aiGateway, traceRecorder }),
  });
  const repositories: WorkspaceRepositories = buildWorkspaceRepositories({
    fileSystem,
    workspaceLocator,
    configBridge,
    secretStore,
    caches,
    cards,
    scenes,
    summaries,
    fetch: dependencies.fetch ?? globalThis.fetch,
  });
  const sceneNarration: SceneNarrationResolver = new SceneNarrationResolver({
    scenes,
    chapterOutlines: repositories.chapterOutlines,
    narratorCards: repositories.narratorCards,
  });

  return {
    fileSystem,
    workspaceLocator,
    logger,
    configBridge,
    secretStore,
    generator,
    caches,
    cards,
    scenes,
    summaries,
    aiGateway,
    providerRegistry: aiProviderRegistry,
    traceRecorder,
    repositories,
    sceneNarration,
    runLocks,
    usageLedger,
    usageMeter,
    sceneRunReporter,
  };
}

function recordUsageWithoutFailingPaidGeneration(
  sinks: readonly (IUsageSink | undefined)[],
  logger: IStoryboardLogger,
): IUsageSink {
  const presentSinks: readonly IUsageSink[] = sinks.filter(
    (sink): sink is IUsageSink => sink !== undefined,
  );

  return {
    record: async (workspaceRoot, usage): Promise<void> => {
      for (const sink of presentSinks) {
        try {
          await sink.record(workspaceRoot, usage);
        } catch (error) {
          logger.error('사용량 기록에 실패했습니다.', error);
        }
      }
    },
  };
}
