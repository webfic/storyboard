import {
  AiGateway,
  type AiProviderRegistry,
  createAiProviderRegistry,
  GenerationTraceRecorder,
  recordUsageWithoutFailingPaidGeneration,
  UsageLedgerRecorder,
  UsageMeter,
} from '@storyboard/story-ai';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import { ChronologyCardReferences } from '@storyboard/story-planning';
import { buildSceneStores, type SceneStores } from '#app/composition/sceneStores';
import { SceneManager } from '#app/scenes/sceneManager';
import type { ChapterSummaryLedger } from '@storyboard/story-memory';
import { buildMemoryStores, type MemoryStores } from '#app/composition/memoryStores';
import { MemoryManager } from '#app/memory/memoryManager';
import { pipelineDefaults, type SceneNarrationResolver } from '@storyboard/story-drafts';
import { buildDraftStores, type DraftStores } from '#app/composition/draftStores';
import { DraftManager } from '#app/drafts/draftManager';
import { WorkspaceStores } from '@storyboard/story-cache';
import { type NoteHttpFetch } from '@storyboard/story-notes';
import { buildPlanningStores, type PlanningStores } from '#app/composition/planningStores';
import { ProjectManager } from '#app/planning/projectManager';
import { ChronologyManager } from '#app/planning/chronologyManager';
import { ChronologyProposalDesk } from '#app/planning/chronologyProposalDesk';
import { DraftConfirmationDesk } from '#app/drafts/draftConfirmationDesk';
import { DraftConfirmations } from '#app/drafts/draftConfirmations';
import { EventSceneMaker } from '#app/planning/eventSceneMaker';
import { ChronologyBoardMaker } from '#app/planning/chronologyBoardMaker';
import { StudioQuestionDesk } from '#app/studio/studioQuestionDesk';
import { SceneQuestionDesk } from '#app/scenes/sceneQuestionDesk';
import type { WorkspaceCards } from '@storyboard/story-cards';
import { buildCardStores, type CardStores } from '#app/composition/cardStores';
import { CardManager } from '#app/cards/cardManager';
import { type IWorkspaceStores, WorkspaceCaches } from '@storyboard/story-cache';
import {
  type IFileSystem,
  type ISqlDatabaseHost,
  type IStoryboardLogger,
  type IUsageSink,
  type IWorkspaceLocator,
} from '@storyboard/story-host';
import { type WorkspaceRunLockOwner } from '@storyboard/story-model';
import { applyPromptTuningOverrides } from '@storyboard/story-ai';
import type { ConfigBridge, SecretStore } from '@storyboard/story-settings';
import { SettingsManager } from '#app/settings/settingsManager';
import { AiManager } from '#app/ai/aiManager';
import { ManuscriptAssemblyRepository } from '#app/manuscript/manuscriptAssemblyRepository';
import { ManuscriptManager } from '#app/manuscript/manuscriptManager';
import { buildNoteStores, type NoteStores } from '#app/composition/noteStores';
import { NoteManager } from '#app/notes/noteManager';
import { InterviewManager } from '#app/interviews/interviewManager';
import { WorkspaceRunLocks } from '@storyboard/story-workspace';
import { RunGate } from '#app/workspace/runGate';
import { WorkspaceManager } from '#app/workspace/workspaceManager';
import { NovelManager } from '#app/novel/novelManager';
import { StudioFollowUpRepository } from '@storyboard/story-studio';
import { StudioContextRepository } from '#app/studio/studioContextRepository';
import { StudioManager } from '#app/studio/studioManager';
import { StudioProposalApplier } from '#app/studio/studioProposalApplier';
import { describeParameters, type ParameterReport } from '#app/parameterRegistry';
import { emptyRunParameters, type RunParameters } from '#app/runParameters';
import { loadResourceOverrides, ResourceOverrideLoader } from '#app/resourceOverrides';
import type { ResourceOverrideReport } from '#app/workspace/resourceOverrideLoader';
import { describeWorkspaceStatus, type WorkspaceStatus } from '#app/workspaceStatus';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import type { StoryUri } from '@storyboard/story-format';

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

interface EngineGraph {
  readonly projectDesk: ProjectManager;
  readonly chronologyDesk: ChronologyManager;
  readonly chronologyProposalDesk: ChronologyProposalDesk;
  readonly draftConfirmationDesk: DraftConfirmationDesk;
  readonly eventSceneMaker: EventSceneMaker;
  readonly chronologyBoardMaker: ChronologyBoardMaker;
  readonly studioQuestionDesk: StudioQuestionDesk;
  readonly manuscriptDesk: ManuscriptManager;
  readonly noteDesk: NoteManager;
  readonly interviewDesk: InterviewManager;
  readonly studioDesk: StudioManager;
  readonly workspaceDesk: WorkspaceManager;
  readonly novelDesk: NovelManager;
  readonly aiDesk: AiManager;
  readonly settings: SettingsManager;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly caches: WorkspaceCaches;
  readonly cardDesk: CardManager;
  readonly sceneDesk: SceneManager;
  readonly memoryDesk: MemoryManager;
  readonly draftDesk: DraftManager;
  readonly usageLedger: UsageLedgerRecorder;
  readonly usageMeter: UsageMeter;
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
  public readonly chronology: ChronologyManager;
  public readonly chronologyProposals: ChronologyProposalDesk;
  public readonly draftConfirmations: DraftConfirmationDesk;
  public readonly eventScenes: EventSceneMaker;
  public readonly chronologyBoard: ChronologyBoardMaker;
  public readonly studioQuestions: StudioQuestionDesk;
  public readonly workspace: WorkspaceManager;
  public readonly runGate: RunGate;
  private readonly resourceRoots: readonly StoryUri[];
  private readonly runParameters: RunParameters;
  public readonly ai: AiManager;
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
    this.manuscript = services.manuscriptDesk;
    this.cards = services.cardDesk;
    this.scenes = services.sceneDesk;
    this.memory = services.memoryDesk;
    this.novel = services.novelDesk;
    this.studio = services.studioDesk;
    this.notes = services.noteDesk;
    this.interviews = services.interviewDesk;
    this.project = services.projectDesk;
    this.chronology = services.chronologyDesk;
    this.chronologyProposals = services.chronologyProposalDesk;
    this.draftConfirmations = services.draftConfirmationDesk;
    this.eventScenes = services.eventSceneMaker;
    this.chronologyBoard = services.chronologyBoardMaker;
    this.studioQuestions = services.studioQuestionDesk;
    this.workspace = services.workspaceDesk;
    this.runGate = services.workspaceDesk.runGate;
    this.resourceRoots = dependencies.resourceRoots ?? [];
    this.runParameters = dependencies.runParameters ?? emptyRunParameters;
    applyPromptTuningOverrides(this.runParameters.promptConfigs);
    this.ai = services.aiDesk;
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
  const confirmations: DraftConfirmations = new DraftConfirmations({
    fileSystem: foundation.fileSystem,
    chronology: foundation.planningStores.chronology,
    scenes: foundation.sceneStores.bundles,
  });
  const memoryDesk: MemoryManager = new MemoryManager({
    confirmations,
    stores: foundation.memoryStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    scenes: foundation.sceneStores,
    project: foundation.planningStores.project,
    chapterSummaries: foundation.manuscriptAssembly,
    chapterDrafts: foundation.draftStores.drafts,
    sceneBreakFormat: foundation.draftStores.sceneBreakFormat,
  });
  const sceneQuestions: SceneQuestionDesk = new SceneQuestionDesk({
    scenes: foundation.scenes,
    chronology: foundation.planningStores.chronology,
    fileSystem: foundation.fileSystem,
    cards: foundation.cards,
    workspaceStores: foundation.workspaceStores,
  });
  const draftDesk: DraftManager = new DraftManager({
    stores: foundation.draftStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    workspaceLocator: foundation.workspaceLocator,
    configBridge: foundation.configBridge,
    generator: foundation.generator,
    aiGateway: foundation.aiGateway,
    scenes: foundation.sceneStores,
    project: foundation.planningStores.project,
    memoryStores: foundation.memoryStores,
    memory: memoryDesk,
    workspaceStores: foundation.workspaceStores,
    sceneQuestions,
    cards: foundation.cards,
    chronology: foundation.planningStores.chronology,
    confirmations,
  });
  const studioContext: StudioContextRepository = new StudioContextRepository(
    foundation.fileSystem,
    foundation.draftStores.revisionPlanRecorder,
    foundation.cards,
    foundation.scenes,
    foundation.summaries,
    foundation.draftStores.draftHistoryArchiver,
  );
  const studioFollowUps: StudioFollowUpRepository = new StudioFollowUpRepository(
    foundation.fileSystem,
  );
  const studioProposalApplier: StudioProposalApplier = new StudioProposalApplier({
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    context: studioContext,
    followUps: studioFollowUps,
    revisions: foundation.draftStores.draftHistoryArchiver,
  });
  const cardDesk: CardManager = new CardManager({
    stores: foundation.cardStores,
    fileSystem: foundation.fileSystem,
    caches: foundation.caches,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    workspaceStores: foundation.workspaceStores,
    referenceHolders: [
      foundation.sceneStores.cardReferences,
      new ChronologyCardReferences(foundation.planningStores.chronology),
    ],
    studioProposals: studioProposalApplier,
    recommendations: foundation.sceneStores.cardRecommendations,
  });
  const sceneDesk: SceneManager = new SceneManager({
    stores: foundation.sceneStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    cards: foundation.cards,
    chronology: foundation.planningStores.chronology,
    questions: sceneQuestions,
    renameFollowers: [foundation.draftStores.revisionPlanRecorder],
  });
  const chronologyDesk: ChronologyManager = new ChronologyManager({
    chronology: foundation.planningStores.chronology,
    scenes: foundation.scenes,
    cards: foundation.cards,
  });
  const chronologyProposalDesk: ChronologyProposalDesk = new ChronologyProposalDesk({
    chronology: foundation.planningStores.chronology,
    scenes: foundation.scenes,
    cards: foundation.cards,
    outline: foundation.planningStores.outline,
    fileSystem: foundation.fileSystem,
    aiGateway: foundation.aiGateway,
    manager: chronologyDesk,
  });
  const draftConfirmationDesk: DraftConfirmationDesk = new DraftConfirmationDesk({
    confirmations,
    storyLedger: foundation.memoryStores.storyLedger,
    chronology: chronologyDesk,
    scenes: foundation.scenes,
  });
  const projectDesk: ProjectManager = new ProjectManager({
    stores: foundation.planningStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    cards: foundation.cards,
    scenes: foundation.scenes,
    cardWriter: foundation.cardStores.writer,
    narratorCards: foundation.cardStores.narrators,
    workspaceStores: foundation.workspaceStores,
  });
  const manuscriptDesk: ManuscriptManager = new ManuscriptManager({
    assembly: foundation.manuscriptAssembly,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    revisionPlanRecorder: foundation.draftStores.revisionPlanRecorder,
  });
  const noteDesk: NoteManager = new NoteManager({
    stores: foundation.noteStores,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    aiGateway: foundation.aiGateway,
    secretStore: foundation.secretStore,
    fetch: dependencies.fetch ?? globalThis.fetch,
    cards: foundation.cards,
    cardWriter: foundation.cardStores.writer,
    storyFeatures: foundation.planningStores.storyFeatures,
    outline: foundation.planningStores.outline,
  });
  const interviewDesk: InterviewManager = new InterviewManager({
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    caches: foundation.caches,
    configBridge: foundation.configBridge,
    aiGateway: foundation.aiGateway,
    cards: foundation.cards,
    scenes: foundation.scenes,
    sceneSidebar: foundation.draftStores.sceneSidebar,
    cardSidebar: foundation.cardStores.sidebar,
    project: foundation.planningStores.project,
    outline: foundation.planningStores.outline,
    noteAbsorb: foundation.noteStores.absorb,
    sceneNarration: foundation.draftStores.sceneNarration,
  });
  const studioDesk: StudioManager = new StudioManager({
    context: studioContext,
    followUps: studioFollowUps,
    proposalApplier: studioProposalApplier,
    logger: foundation.logger,
    caches: foundation.caches,
    aiGateway: foundation.aiGateway,
    cards: foundation.cards,
    scenes: foundation.scenes,
    createCard: cardDesk.creator,
    createScene: sceneDesk.creator,
    configBridge: foundation.configBridge,
    project: projectDesk,
  });
  const eventSceneMaker: EventSceneMaker = new EventSceneMaker({
    chronology: chronologyDesk,
    scenes: foundation.scenes,
    studio: studioDesk,
  });
  const chronologyBoardMaker: ChronologyBoardMaker = new ChronologyBoardMaker({
    chronology: chronologyDesk,
    scenes: foundation.scenes,
    cards: foundation.cards,
  });
  const studioQuestionDesk: StudioQuestionDesk = new StudioQuestionDesk({
    sceneQuestions: sceneDesk.questions,
    proposals: chronologyProposalDesk,
    confirmations: draftConfirmationDesk,
    cards: cardDesk,
    drafts: draftDesk,
  });
  const runLocks: WorkspaceRunLocks = new WorkspaceRunLocks({ caches: foundation.caches });
  const workspaceDesk: WorkspaceManager = new WorkspaceManager({
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    caches: foundation.caches,
    cards: foundation.cards,
    scenes: foundation.scenes,
    memory: memoryDesk,
    resourceOverrides: new ResourceOverrideLoader({
      fileSystem: foundation.fileSystem,
      roots: dependencies.resourceRoots ?? [],
    }),
    runLocks,
    runGate: new RunGate({ runLocks, owner: options.lockOwner }),
  });
  const novelDesk: NovelManager = new NovelManager({
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    caches: foundation.caches,
    configBridge: foundation.configBridge,
    aiGateway: foundation.aiGateway,
    cardFacts: foundation.sceneStores.cardFacts,
    summaries: foundation.summaries,
    chapterDrafts: foundation.draftStores.drafts,
    planning: foundation.planningStores,
    cardWriter: foundation.cardStores.writer,
    revisionPlanRecorder: foundation.draftStores.revisionPlanRecorder,
    project: projectDesk,
    manuscript: manuscriptDesk,
    drafts: draftDesk,
    memory: memoryDesk,
    workspace: workspaceDesk,
  });

  return {
    projectDesk,
    chronologyDesk,
    chronologyProposalDesk,
    draftConfirmationDesk,
    eventSceneMaker,
    chronologyBoardMaker,
    studioQuestionDesk,
    manuscriptDesk,
    noteDesk,
    interviewDesk,
    studioDesk,
    workspaceDesk,
    novelDesk,
    aiDesk: new AiManager({
      aiGateway: foundation.aiGateway,
      configBridge: foundation.configBridge,
      secretStore: foundation.secretStore,
    }),
    settings: foundation.settings,
    fileSystem: foundation.fileSystem,
    logger: foundation.logger,
    caches: foundation.caches,
    cardDesk,
    sceneDesk,
    memoryDesk,
    draftDesk,
    usageLedger: foundation.usageLedger,
    usageMeter: foundation.usageMeter,
  };
}

function buildEngineFoundation(
  dependencies: StoryboardApplicationDependencies,
  options: StoryboardApplicationOptions,
): EngineFoundation {
  const { fileSystem, workspaceLocator, logger, secretStore, configBridge } = dependencies;
  const { generator } = options;

  const settings: SettingsManager = new SettingsManager({ configBridge, secretStore });
  const caches: WorkspaceCaches = new WorkspaceCaches({
    host: dependencies.sqlDatabaseHost,
    fileSystem,
  });
  const cardStores: CardStores = buildCardStores({ fileSystem, caches, logger });
  const cards: WorkspaceCards = cardStores.bundles;
  const sceneStores: SceneStores = buildSceneStores({ fileSystem, caches, cards });
  const scenes: WorkspaceScenes = sceneStores.bundles;
  const planningStores: PlanningStores = buildPlanningStores({
    fileSystem,
    cards,
    narratorCards: cardStores.narrators,
    scenes: sceneStores,
  });
  const memoryStores: MemoryStores = buildMemoryStores({
    fileSystem,
    caches,
    cards,
    scenes: sceneStores,
    project: planningStores.project,
    voiceSamples: pipelineDefaults.voiceSamples,
  });
  const summaries: ChapterSummaryLedger = memoryStores.summaries;
  const providerRegistry: AiProviderRegistry = createAiProviderRegistry({
    secretStore,
    configBridge,
    requireConfiguredProvider: true,
    onRiskWarning: (message) => logger.warn(message),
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
  const aiGateway: AiGateway = new AiGateway({
    providerRegistry,
    usageSink,
    logger,
    traceRecorder,
    usageMeter,
    usageLedger,
  });
  const workspaceStores: IWorkspaceStores = new WorkspaceStores({ caches });
  const draftStores: DraftStores = buildDraftStores({
    fileSystem,
    workspaceLocator,
    caches,
    configBridge,
    cards,
    narratorCards: cardStores.narrators,
    scenes: sceneStores,
    memory: memoryStores,
  });
  const manuscriptAssembly: ManuscriptAssemblyRepository = new ManuscriptAssemblyRepository(
    fileSystem,
    sceneStores.cardFacts,
    sceneStores.chapters,
    memoryStores.summaries,
  );
  const noteStores: NoteStores = buildNoteStores({
    fileSystem,
    caches,
    cards,
    scenes,
    project: planningStores.project,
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
    manuscriptAssembly,
    noteStores,
    summaries,
    aiGateway,
    providerRegistry: aiGateway.registry,
    traceRecorder,
    workspaceStores,
    sceneNarration,
    usageLedger: aiGateway.ledger,
    usageMeter: aiGateway.usage,
  };
}
