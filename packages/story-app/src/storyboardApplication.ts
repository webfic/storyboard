import {
  buildAiModule,
  type AiGateway,
  type GenerationTraceRecorder,
  type UsageLedgerRecorder,
  type UsageMeter,
} from '@storyboard/story-ai';
import {
  buildSceneStores,
  buildScenesModule,
  type SceneManager,
  type SceneStores,
  type WorkspaceScenes,
} from '@storyboard/story-scenes';
import {
  buildMemoryModule,
  buildMemoryStores,
  type ChapterSummaryLedger,
  type MemoryManager,
  type MemoryStores,
} from '@storyboard/story-memory';
import {
  buildDraftStores,
  buildDraftsModule,
  pipelineDefaults,
  type DraftManager,
  type DraftStores,
  type RevisionPlanRecorder,
  type SceneNarrationResolver,
} from '@storyboard/story-drafts';
import {
  WorkspaceRunLocks,
  WorkspaceStores,
  type INovelRunStateRepository,
} from '@storyboard/story-engine';
import { type NoteHttpFetch } from '@storyboard/story-notes';
import {
  buildPlanningModule,
  buildPlanningStores,
  type ApplyStoryProposals,
  type CompleteStoryScenesUseCase,
  type GenerateOutlineUseCase,
  type INovelOutlineRepository,
  type PlanningStores,
  type ProjectManager,
  type SeedScenesUseCase,
} from '@storyboard/story-planning';
import {
  buildCardStores,
  buildCardsModule,
  type CardManager,
  type CardStores,
  type WorkspaceCards,
} from '@storyboard/story-cards';
import {
  buildCacheModule,
  type IWorkspaceStores,
  type WorkspaceCaches,
} from '@storyboard/story-cache';
import {
  type IFileSystem,
  type ISqlDatabaseHost,
  type IStoryboardLogger,
  type IUsageSink,
  type IWorkspaceLocator,
} from '@storyboard/story-host';
import { type WorkspaceRunLockOwner } from '@storyboard/story-model';
import { applyPromptTuningOverrides } from '@storyboard/story-ai';
import {
  buildSettingsModule,
  type ConfigBridge,
  type SecretStore,
  type SettingsManager,
} from '@storyboard/story-settings';
import { ManuscriptManager } from '@storyboard/story-manuscript';
import { NoteManager } from '@storyboard/story-notes';
import { InterviewManager } from '@storyboard/story-interviews';
import { WorkspaceManager } from '#app/managers/workspaceManager';
import { NovelManager } from '#app/managers/novelManager';
import { StudioManager } from '@storyboard/story-studio';
import { RunGate } from '#app/runGate';
import { describeParameters, type ParameterReport } from '#app/parameterRegistry';
import { emptyRunParameters, type RunParameters } from '#app/runParameters';
import { loadResourceOverrides, type ResourceOverrideReport } from '#app/resourceOverrides';
import { describeWorkspaceStatus, type WorkspaceStatus } from '#app/workspaceStatus';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import { buildInterviewServices, type InterviewServices } from '#app/composition/interviewServices';
import { buildManuscriptServices, type ManuscriptServices } from '#app/composition/manuscriptServices';
import { buildNoteServices, type NoteServices } from '#app/composition/noteServices';
import { buildNovelServices, type NovelServices } from '#app/composition/novelServices';
import {
  buildStudioProposalServices,
  buildStudioServices,
  type StudioProposalServices,
  type StudioServices,
} from '#app/composition/studioServices';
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
    NovelServices,
    NoteServices,
    InterviewServices,
    StudioServices {
  readonly projectDesk: ProjectManager;
  readonly generateOutlineUseCase: GenerateOutlineUseCase;
  readonly seedScenesUseCase: SeedScenesUseCase;
  readonly completeStoryScenesUseCase: CompleteStoryScenesUseCase;
  readonly applyStoryProposals: ApplyStoryProposals;
  readonly aiGateway: AiGateway;
  readonly settings: SettingsManager;
  readonly configBridge: ConfigBridge;
  readonly secretStore: SecretStore;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly cardDesk: CardManager;
  readonly scenes: WorkspaceScenes;
  readonly sceneDesk: SceneManager;
  readonly memoryDesk: MemoryManager;
  readonly draftDesk: DraftManager;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly runLocks: WorkspaceRunLocks;
  readonly usageLedger: UsageLedgerRecorder;
  readonly usageMeter: UsageMeter;
  readonly novelRunStateRepository: INovelRunStateRepository;
  readonly novelOutline: INovelOutlineRepository;
}

export class StoryboardApplication {
  public readonly drafts: DraftManager;
  public readonly manuscript: ManuscriptManager;
  public readonly cards: CardManager;
  public readonly scenes: SceneManager;
  public readonly memory: MemoryManager;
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

    this.drafts = services.draftDesk;
    this.manuscript = new ManuscriptManager(services);
    this.cards = services.cardDesk;
    this.scenes = services.sceneDesk;
    this.memory = services.memoryDesk;
    this.novel = new NovelManager(services);
    this.studio = new StudioManager(services);
    this.notes = new NoteManager(services);
    this.interviews = new InterviewManager(services);
    this.project = services.projectDesk;
    this.runGate = new RunGate({ runLocks: services.runLocks, owner: options.lockOwner });
    this.resourceRoots = dependencies.resourceRoots ?? [];
    this.runParameters = dependencies.runParameters ?? emptyRunParameters;
    applyPromptTuningOverrides(this.runParameters.promptConfigs);
    this.workspace = new WorkspaceManager({
      fileSystem: services.fileSystem,
      cards: services.cards,
      scenes: services.scenes,
      caches: services.caches,
      memory: services.memoryDesk,
      resourceRoots: this.resourceRoots,
      runGate: this.runGate,
      logger: services.logger,
    });
    this.aiGateway = services.aiGateway;
    this.settings = services.settings;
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
      memory: this.memory,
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
  const memoryDesk: MemoryManager = buildMemoryModule({
    stores: foundation.memoryStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    scenes: foundation.sceneStores,
    project: repositories.project,
    chapterSummaries: repositories.chapterSummaries,
    chapterDrafts: foundation.draftStores.drafts,
    sceneBreakFormat: foundation.draftStores.sceneBreakFormat,
  });
  const manuscript: ManuscriptServices = buildManuscriptServices(foundation);
  const draftDesk: DraftManager = buildDraftsModule({
    stores: foundation.draftStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    workspaceLocator: foundation.workspaceLocator,
    configBridge: foundation.configBridge,
    generator: foundation.generator,
    aiGateway: foundation.aiGateway,
    scenes: foundation.sceneStores,
    project: repositories.project,
    memoryStores: foundation.memoryStores,
    memory: memoryDesk,
    workspaceStores: repositories.workspaceStores,
  });
  const studioProposals: StudioProposalServices = buildStudioProposalServices(foundation, {
    drafts: foundation.draftStores,
  });
  const cardDesk: CardManager = buildCardsModule({
    stores: foundation.cardStores,
    fileSystem: foundation.fileSystem,
    caches: foundation.caches,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    workspaceStores: repositories.workspaceStores,
    referenceHolders: [foundation.sceneStores.cardReferences],
    studioProposals: studioProposals.studioProposalApplier,
    recommendations: foundation.sceneStores.cardRecommendations,
  });
  const sceneDesk: SceneManager = buildScenesModule({
    stores: foundation.sceneStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    cards: foundation.cards,
    renameFollowers: [foundation.draftStores.revisionPlanRecorder],
  });
  const projectDesk: ProjectManager = buildPlanningModule({
    stores: foundation.planningStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    cards: foundation.cards,
    scenes: foundation.scenes,
    cardWriter: foundation.cardStores.writer,
    narratorCards: foundation.cardStores.narrators,
    workspaceStores: repositories.workspaceStores,
  });

  return {
    projectDesk,
    generateOutlineUseCase: projectDesk.outlineGenerator,
    seedScenesUseCase: projectDesk.sceneSeeder,
    completeStoryScenesUseCase: projectDesk.sceneCompleter,
    applyStoryProposals: projectDesk.storyProposals,
    aiGateway: foundation.aiGateway,
    settings: foundation.settings,
    configBridge: foundation.configBridge,
    secretStore: foundation.secretStore,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    caches: foundation.caches,
    cards: foundation.cards,
    cardDesk,
    scenes: foundation.scenes,
    sceneDesk,
    memoryDesk,
    draftDesk,
    revisionPlanRecorder: foundation.draftStores.revisionPlanRecorder,
    runLocks: foundation.runLocks,
    usageLedger: foundation.usageLedger,
    usageMeter: foundation.usageMeter,
    novelRunStateRepository: repositories.novelRunState,
    novelOutline: repositories.novelOutline,
    ...manuscript,
    ...buildNovelServices(foundation, {
      manuscript,
      drafts: draftDesk,
      draftStores: foundation.draftStores,
      memory: memoryDesk,
    }),
    ...buildNoteServices(foundation),
    ...buildInterviewServices(foundation),
    ...buildStudioServices(foundation, { proposals: studioProposals, cardDesk, sceneDesk }),
  };
}

function buildEngineFoundation(
  dependencies: StoryboardApplicationDependencies,
  options: StoryboardApplicationOptions,
): EngineFoundation {
  const { fileSystem, workspaceLocator, logger, secretStore, configBridge } = dependencies;
  const { generator } = options;

  const settings: SettingsManager = buildSettingsModule({ configBridge, secretStore });
  const caches: WorkspaceCaches = buildCacheModule({
    sqlDatabaseHost: dependencies.sqlDatabaseHost,
    fileSystem,
  });
  const runLocks: WorkspaceRunLocks = new WorkspaceRunLocks({ caches });
  const cardStores: CardStores = buildCardStores({ fileSystem, caches, logger });
  const cards: WorkspaceCards = cardStores.bundles;
  const sceneStores: SceneStores = buildSceneStores({ fileSystem, caches, cards });
  const scenes: WorkspaceScenes = sceneStores.bundles;
  const planningStores: PlanningStores = buildPlanningStores({
    fileSystem,
    cards,
    scenes: sceneStores,
  });
  const memoryStores: MemoryStores = buildMemoryStores({
    fileSystem,
    caches,
    cards,
    scenes: sceneStores,
    voiceSamples: pipelineDefaults.voiceSamples,
  });
  const summaries: ChapterSummaryLedger = memoryStores.summaries;
  const aiGateway: AiGateway = buildAiModule({
    settings,
    caches,
    fileSystem,
    logger,
    ...(dependencies.usageObserver === undefined
      ? {}
      : { usageObserver: dependencies.usageObserver }),
  });
  const traceRecorder: GenerationTraceRecorder = aiGateway.traces;
  const workspaceStores: IWorkspaceStores = new WorkspaceStores({ fileSystem, caches });
  const draftStores: DraftStores = buildDraftStores({
    fileSystem,
    workspaceLocator,
    caches,
    configBridge,
    cards,
    narratorCards: cardStores.narrators,
    scenes: sceneStores,
    memory: memoryStores,
    workspaceStores,
  });
  const repositories: WorkspaceRepositories = buildWorkspaceRepositories({
    fileSystem,
    secretStore,
    caches,
    cardStores,
    sceneStores,
    planningStores,
    memoryStores,
    draftStores,
    workspaceStores,
    fetch: dependencies.fetch ?? globalThis.fetch,
  });
  const sceneNarration: SceneNarrationResolver = draftStores.sceneNarration;

  return {
    fileSystem,
    workspaceLocator,
    logger,
    configBridge,
    secretStore,
    settings,
    generator,
    caches,
    cardStores,
    cards,
    sceneStores,
    scenes,
    planningStores,
    memoryStores,
    draftStores,
    summaries,
    aiGateway,
    providerRegistry: aiGateway.registry,
    traceRecorder,
    repositories,
    sceneNarration,
    runLocks,
    usageLedger: aiGateway.ledger,
    usageMeter: aiGateway.usage,
  };
}
