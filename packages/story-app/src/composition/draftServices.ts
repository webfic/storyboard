import {
  ApplyDraftFormatUseCase,
  AugmentDraftUseCase,
  CheckDraftUseCase,
  CondenseDraftUseCase,
  DraftHistoryArchiver,
  EditSceneBeatUseCase,
  ExpandDraftUseCase,
  GenerateAllDraftsUseCase,
  GenerateDraftUseCase,
  GenerateSceneBeatsUseCase,
  GenerateStoryStateUseCase,
  MoveSceneUseCase,
  RemoveSceneUseCase,
  RenameSceneUseCase,
  ReviseAfterGenerateGate,
  ReviseDraftUseCase,
  RevisionPlanRecorder,
  SaveDraftEditUseCase,
  SetSceneTargetLengthUseCase,
} from '@storyboard/story-engine';
import type { EngineFoundation } from '#app/composition/engineFoundation';
import type { ManuscriptServices } from '#app/composition/manuscriptServices';

export interface DraftServices {
  readonly applyDraftFormatUseCase: ApplyDraftFormatUseCase;
  readonly augmentDraftUseCase: AugmentDraftUseCase;
  readonly checkDraftUseCase: CheckDraftUseCase;
  readonly condenseDraftUseCase: CondenseDraftUseCase;
  readonly expandDraftUseCase: ExpandDraftUseCase;
  readonly generateAllDraftsUseCase: GenerateAllDraftsUseCase;
  readonly generateDraftUseCase: GenerateDraftUseCase;
  readonly generateSceneBeatsUseCase: GenerateSceneBeatsUseCase;
  readonly generateStoryStateUseCase: GenerateStoryStateUseCase;
  readonly renameSceneUseCase: RenameSceneUseCase;
  readonly moveSceneUseCase: MoveSceneUseCase;
  readonly removeSceneUseCase: RemoveSceneUseCase;
  readonly setSceneTargetLengthUseCase: SetSceneTargetLengthUseCase;
  readonly editSceneBeatUseCase: EditSceneBeatUseCase;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly reviseAfterGenerateGate: ReviseAfterGenerateGate;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
  readonly reviseDraftUseCase: ReviseDraftUseCase;
  readonly saveDraftEditUseCase: SaveDraftEditUseCase;
}

export interface DraftServiceInputs {
  readonly manuscript: ManuscriptServices;
}

export function buildDraftServices(
  foundation: EngineFoundation,
  inputs: DraftServiceInputs,
): DraftServices {
  const {
    logger,
    fileSystem,
    workspaceLocator,
    configBridge,
    generator,
    caches,
    cards,
    scenes,
    aiGateway,
    providerRegistry,
    traceRecorder,
    repositories,
    sceneNarration,
    sceneRunReporter,
    usageMeter,
  } = foundation;
  const revisionPlanRecorder: RevisionPlanRecorder = new RevisionPlanRecorder({
    fileSystem,
    caches,
  });
  const draftHistoryArchiver: DraftHistoryArchiver = new DraftHistoryArchiver({
    scenes,
    workspaceStores: repositories.workspaceStores,
  });
  const generateDraftUseCase: GenerateDraftUseCase = new GenerateDraftUseCase({
    logger,
    fileSystem,
    workspaceLocator,
    configBridge,
    generator,
    workspaceStores: repositories.workspaceStores,
    scenes,
    aiGateway,
    traceRecorder,
    drafts: repositories.drafts,
    sceneRepository: repositories.scenes,
    sceneCache: repositories.sceneCache,
    project: repositories.project,
    sceneContext: repositories.sceneContext,
    storyLedger: repositories.storyLedger,
    sceneInputHasher: repositories.sceneInputHasher,
    sceneNarration,
    chapterOutlines: repositories.chapterOutlines,
    chapterSummaryLedger: repositories.chapterSummaryLedger,
    draftInputRecord: repositories.draftInputRecord,
    sceneMemory: repositories.sceneMemory,
    draftHistoryArchiver,
    chapterSummaryRefresher: inputs.manuscript.chapterSummaryRefresher,
  });
  const reviseDraftUseCase: ReviseDraftUseCase = new ReviseDraftUseCase({
    logger,
    fileSystem,
    configBridge,
    generator,
    project: repositories.project,
    scenes,
    sceneContext: repositories.sceneContext,
    storyLedger: repositories.storyLedger,
    sceneNarration,
    aiGateway,
    providerRegistry,
    traceRecorder,
    sceneCache: repositories.sceneCache,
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

  return {
    applyDraftFormatUseCase: new ApplyDraftFormatUseCase({
      logger,
      fileSystem,
      generator,
      aiGateway,
      project: repositories.project,
    }),
    augmentDraftUseCase: new AugmentDraftUseCase({
      logger,
      scenes,
      project: repositories.project,
      sceneContext: repositories.sceneContext,
      aiGateway,
      draftHistoryArchiver,
    }),
    checkDraftUseCase: new CheckDraftUseCase({
      logger,
      scenes,
      sceneContext: repositories.sceneContext,
      aiGateway,
    }),
    condenseDraftUseCase: new CondenseDraftUseCase({
      logger,
      configBridge,
      scenes,
      sceneContext: repositories.sceneContext,
      aiGateway,
    }),
    expandDraftUseCase: new ExpandDraftUseCase({ logger, aiGateway }),
    generateAllDraftsUseCase: new GenerateAllDraftsUseCase({
      logger,
      sceneBatches: repositories.sceneBatches,
      generateDraftUseCase,
      reviseAfterGenerateGate,
      sceneRunReporter,
      usageMeter,
    }),
    generateDraftUseCase,
    generateSceneBeatsUseCase: new GenerateSceneBeatsUseCase({
      logger,
      configBridge,
      aiGateway,
      sceneRepository: repositories.scenes,
      sceneContext: repositories.sceneContext,
    }),
    generateStoryStateUseCase: new GenerateStoryStateUseCase({
      logger,
      fileSystem,
      workspaceLocator,
      configBridge,
      scenes,
      aiGateway,
      traceRecorder,
      sceneRepository: repositories.scenes,
      project: repositories.project,
      drafts: repositories.drafts,
      sceneContext: repositories.sceneContext,
      storyLedger: repositories.storyLedger,
      sceneInputHasher: repositories.sceneInputHasher,
      sceneNarration,
      chapterOutlines: repositories.chapterOutlines,
      chapterSummaryLedger: repositories.chapterSummaryLedger,
    }),
    renameSceneUseCase: new RenameSceneUseCase({
      logger,
      fileSystem,
      scenes,
      sceneRenumberer: repositories.sceneRenumberer,
      revisionPlanRecorder,
    }),
    moveSceneUseCase: new MoveSceneUseCase({
      logger,
      scenes,
      sceneRenumberer: repositories.sceneRenumberer,
    }),
    removeSceneUseCase: new RemoveSceneUseCase({
      logger,
      fileSystem,
      cards,
      scenes,
      sceneRenumberer: repositories.sceneRenumberer,
    }),
    setSceneTargetLengthUseCase: new SetSceneTargetLengthUseCase({ logger, scenes }),
    editSceneBeatUseCase: new EditSceneBeatUseCase({ logger, scenes }),
    revisionPlanRecorder,
    reviseAfterGenerateGate,
    draftHistoryArchiver,
    reviseDraftUseCase,
    saveDraftEditUseCase: new SaveDraftEditUseCase({ fileSystem, draftHistoryArchiver }),
  };
}
