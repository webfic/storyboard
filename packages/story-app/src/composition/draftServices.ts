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
  type AiGateway,
} from '@storyboard/story-engine';
import type { EngineFoundation } from '#app/composition/engineFoundation';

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

export function buildDraftServices(foundation: EngineFoundation): DraftServices {
  const { host, ai, repositories, sceneRunReporter, usageMeter } = foundation;
  const { logger, fileSystem, caches, cards, scenes, summaries } = host;
  const aiGateway: AiGateway = ai.gateway;
  const revisionPlanRecorder: RevisionPlanRecorder = new RevisionPlanRecorder({
    fileSystem,
    caches,
  });
  const draftHistoryArchiver: DraftHistoryArchiver = new DraftHistoryArchiver({
    fileSystem,
    scenes,
  });
  const generateDraftUseCase: GenerateDraftUseCase = new GenerateDraftUseCase(
    host,
    ai,
    repositories,
  );
  const reviseDraftUseCase: ReviseDraftUseCase = new ReviseDraftUseCase(host, ai, repositories);
  const reviseAfterGenerateGate: ReviseAfterGenerateGate = new ReviseAfterGenerateGate(host, {
    reviseDraftUseCase,
  });

  return {
    applyDraftFormatUseCase: new ApplyDraftFormatUseCase({
      logger,
      fileSystem,
      generator: host.generator,
      aiGateway,
    }),
    augmentDraftUseCase: new AugmentDraftUseCase({
      logger,
      fileSystem,
      cards,
      scenes,
      summaries,
      aiGateway,
      draftHistoryArchiver,
    }),
    checkDraftUseCase: new CheckDraftUseCase({
      logger,
      fileSystem,
      cards,
      scenes,
      summaries,
      aiGateway,
    }),
    condenseDraftUseCase: new CondenseDraftUseCase({
      logger,
      fileSystem,
      configBridge: host.configBridge,
      cards,
      scenes,
      summaries,
      aiGateway,
    }),
    expandDraftUseCase: new ExpandDraftUseCase({ logger, aiGateway }),
    generateAllDraftsUseCase: new GenerateAllDraftsUseCase(host, repositories, {
      generateDraftUseCase,
      reviseAfterGenerateGate,
      sceneRunReporter,
      usageMeter,
    }),
    generateDraftUseCase,
    generateSceneBeatsUseCase: new GenerateSceneBeatsUseCase(host, ai, repositories),
    generateStoryStateUseCase: new GenerateStoryStateUseCase(host, ai, repositories),
    renameSceneUseCase: new RenameSceneUseCase({
      logger,
      fileSystem,
      caches,
      scenes,
      revisionPlanRecorder,
    }),
    moveSceneUseCase: new MoveSceneUseCase({ logger, fileSystem, caches, scenes }),
    removeSceneUseCase: new RemoveSceneUseCase({ logger, fileSystem, caches, cards, scenes }),
    setSceneTargetLengthUseCase: new SetSceneTargetLengthUseCase({ logger, scenes }),
    editSceneBeatUseCase: new EditSceneBeatUseCase({ logger, scenes }),
    revisionPlanRecorder,
    reviseAfterGenerateGate,
    draftHistoryArchiver,
    reviseDraftUseCase,
    saveDraftEditUseCase: new SaveDraftEditUseCase({ fileSystem, draftHistoryArchiver }),
  };
}
