import type { AiGateway } from '@storyboard/story-ai';
import type { IWorkspaceStores, WorkspaceCaches } from '@storyboard/story-cache';
import type { INarratorCardRepository, WorkspaceCards } from '@storyboard/story-cards';
import type { IFileSystem, IStoryboardLogger, IWorkspaceLocator } from '@storyboard/story-host';
import type { MemoryManager, MemoryStores } from '@storyboard/story-memory';
import type { IProjectRepository } from '@storyboard/story-planning';
import type { SceneStores, WorkspaceScenes } from '@storyboard/story-scenes';
import type { ConfigBridge } from '@storyboard/story-settings';
import { DraftManager } from '#drafts/draftManager';
import { DraftHistoryArchiver } from '#drafts/stores/draftHistoryArchiver';
import { DraftRepository } from '#drafts/stores/draftRepository';
import { RevisionPlanRecorder } from '#drafts/stores/revisionPlanRecorder';
import { SceneBatchRepository } from '#drafts/stores/sceneBatchRepository';
import { SceneBreakFormat } from '#drafts/stores/sceneBreakFormat';
import { SceneNarrationResolver } from '#drafts/stores/sceneNarrationResolver';
import { SceneSidebarRepository } from '#drafts/stores/sceneSidebarRepository';
import { ApplyDraftFormatUseCase } from '#drafts/useCases/applyDraftFormatUseCase';
import { AugmentDraftUseCase } from '#drafts/useCases/augmentDraftUseCase';
import { BeatLocator } from '#drafts/useCases/beatLocator';
import { CheckDraftUseCase } from '#drafts/useCases/checkDraftUseCase';
import { CondenseDraftUseCase } from '#drafts/useCases/condenseDraftUseCase';
import { ExpandDraftUseCase } from '#drafts/useCases/expandDraftUseCase';
import { GenerateAllDraftsUseCase } from '#drafts/useCases/generateAllDraftsUseCase';
import { GenerateDraftUseCase } from '#drafts/useCases/generateDraftUseCase';
import { GenerateSceneBeatsUseCase } from '#drafts/useCases/generateSceneBeatsUseCase';
import { GenerateStoryStateUseCase } from '#drafts/useCases/generateStoryStateUseCase';
import { InlineCompleter } from '#drafts/useCases/inlineCompleter';
import { ReviseAfterGenerateGate } from '#drafts/useCases/reviseAfterGenerateGate';
import { ReviseDraftUseCase } from '#drafts/useCases/reviseDraftUseCase';
import { SaveDraftEditUseCase } from '#drafts/useCases/saveDraftEditUseCase';
import { SceneRunReporter } from '#drafts/useCases/sceneRunReport';

export interface DraftStoresDependencies {
  readonly fileSystem: IFileSystem;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly caches: WorkspaceCaches;
  readonly configBridge: ConfigBridge;
  readonly cards: WorkspaceCards;
  readonly narratorCards: INarratorCardRepository;
  readonly scenes: SceneStores;
  readonly memory: MemoryStores;
  readonly workspaceStores: IWorkspaceStores;
}

export interface DraftStores {
  readonly drafts: DraftRepository;
  readonly sceneBatches: SceneBatchRepository;
  readonly sceneSidebar: SceneSidebarRepository;
  readonly sceneNarration: SceneNarrationResolver;
  readonly sceneBreakFormat: SceneBreakFormat;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
}

export interface DraftsModuleDependencies {
  readonly stores: DraftStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly configBridge: ConfigBridge;
  readonly generator: string;
  readonly aiGateway: AiGateway;
  readonly scenes: SceneStores;
  readonly project: IProjectRepository;
  readonly memoryStores: MemoryStores;
  readonly memory: Pick<MemoryManager, 'summaryRefresher'>;
  readonly workspaceStores: IWorkspaceStores;
}

export function buildDraftStores(dependencies: DraftStoresDependencies): DraftStores {
  const { fileSystem, workspaceLocator, caches, configBridge, cards, memory, workspaceStores } =
    dependencies;
  const scenes: WorkspaceScenes = dependencies.scenes.bundles;

  return {
    drafts: new DraftRepository(fileSystem),
    sceneBatches: new SceneBatchRepository(fileSystem, workspaceLocator, scenes),
    sceneSidebar: new SceneSidebarRepository({
      fileSystem,
      scenes,
      cards,
      summaries: memory.summaries,
      sceneCache: memory.sceneCache,
      configBridge,
    }),
    sceneNarration: new SceneNarrationResolver({
      scenes,
      chapterOutlines: dependencies.scenes.chapters,
      narratorCards: dependencies.narratorCards,
    }),
    sceneBreakFormat: new SceneBreakFormat({ configBridge }),
    revisionPlanRecorder: new RevisionPlanRecorder({ fileSystem, caches }),
    draftHistoryArchiver: new DraftHistoryArchiver({ scenes, workspaceStores }),
  };
}

export function buildDraftsModule(dependencies: DraftsModuleDependencies): DraftManager {
  const { stores, fileSystem, logger, workspaceLocator, configBridge, generator, aiGateway } =
    dependencies;
  const { memoryStores, project, workspaceStores } = dependencies;
  const scenes: WorkspaceScenes = dependencies.scenes.bundles;
  const { sceneNarration, revisionPlanRecorder, draftHistoryArchiver } = stores;
  const sceneRunReporter: SceneRunReporter = new SceneRunReporter({
    usageMeter: aiGateway.usage,
    fileSystem,
    configBridge,
    beatLocator: new BeatLocator({ logger, aiGateway, traceRecorder: aiGateway.traces }),
  });
  const generateDraftUseCase: GenerateDraftUseCase = new GenerateDraftUseCase({
    logger,
    fileSystem,
    workspaceLocator,
    configBridge,
    generator,
    workspaceStores,
    scenes,
    aiGateway,
    traceRecorder: aiGateway.traces,
    drafts: stores.drafts,
    sceneCache: memoryStores.sceneCache,
    project,
    sceneContext: memoryStores.sceneContext,
    storyLedger: memoryStores.storyLedger,
    sceneInputHasher: memoryStores.sceneInputHasher,
    sceneNarration,
    chapterOutlines: dependencies.scenes.chapters,
    chapterSummaryLedger: memoryStores.summaries,
    draftInputRecord: memoryStores.draftInputRecord,
    sceneMemory: memoryStores.sceneMemory,
    draftHistoryArchiver,
    chapterSummaryRefresher: dependencies.memory.summaryRefresher,
  });
  const reviseDraftUseCase: ReviseDraftUseCase = new ReviseDraftUseCase({
    logger,
    fileSystem,
    configBridge,
    generator,
    project,
    scenes,
    sceneContext: memoryStores.sceneContext,
    storyLedger: memoryStores.storyLedger,
    sceneNarration,
    aiGateway,
    providerRegistry: aiGateway.registry,
    traceRecorder: aiGateway.traces,
    sceneCache: memoryStores.sceneCache,
    revisionPlanRecorder,
    draftHistoryArchiver,
  });
  const reviseAfterGenerateGate: ReviseAfterGenerateGate = new ReviseAfterGenerateGate({
    logger,
    fileSystem,
    workspaceLocator,
    configBridge,
    revisionPlanRecorder,
    reviseDraftUseCase,
  });

  return new DraftManager({
    generateDraftUseCase,
    generateAllDraftsUseCase: new GenerateAllDraftsUseCase({
      logger,
      sceneBatches: stores.sceneBatches,
      generateDraftUseCase,
      reviseAfterGenerateGate,
      sceneRunReporter,
      usageMeter: aiGateway.usage,
    }),
    generateSceneBeatsUseCase: new GenerateSceneBeatsUseCase({
      logger,
      configBridge,
      aiGateway,
      scenes,
      sceneContext: memoryStores.sceneContext,
    }),
    generateStoryStateUseCase: new GenerateStoryStateUseCase({
      logger,
      fileSystem,
      workspaceLocator,
      configBridge,
      scenes,
      aiGateway,
      traceRecorder: aiGateway.traces,
      project,
      drafts: stores.drafts,
      sceneContext: memoryStores.sceneContext,
      storyLedger: memoryStores.storyLedger,
      sceneInputHasher: memoryStores.sceneInputHasher,
      sceneNarration,
      chapterOutlines: dependencies.scenes.chapters,
      chapterSummaryLedger: memoryStores.summaries,
    }),
    reviseDraftUseCase,
    reviseAfterGenerateGate,
    draftHistoryArchiver,
    applyDraftFormatUseCase: new ApplyDraftFormatUseCase({
      logger,
      fileSystem,
      generator,
      aiGateway,
      project,
    }),
    checkDraftUseCase: new CheckDraftUseCase({
      logger,
      scenes,
      sceneContext: memoryStores.sceneContext,
      aiGateway,
    }),
    augmentDraftUseCase: new AugmentDraftUseCase({
      logger,
      scenes,
      project,
      sceneContext: memoryStores.sceneContext,
      aiGateway,
      draftHistoryArchiver,
    }),
    condenseDraftUseCase: new CondenseDraftUseCase({
      logger,
      configBridge,
      scenes,
      sceneContext: memoryStores.sceneContext,
      aiGateway,
    }),
    expandDraftUseCase: new ExpandDraftUseCase({ logger, aiGateway }),
    inlineCompleter: new InlineCompleter({ aiGateway }),
    saveDraftEditUseCase: new SaveDraftEditUseCase({ fileSystem, draftHistoryArchiver }),
    configBridge,
    sceneSidebarRepository: stores.sceneSidebar,
    fileSystem,
    scenes,
    sceneNarration,
    sceneRunReporter,
  });
}
