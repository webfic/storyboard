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
    applyDraftFormatUseCase: new ApplyDraftFormatUseCase(host, ai),
    augmentDraftUseCase: new AugmentDraftUseCase(host, ai),
    checkDraftUseCase: new CheckDraftUseCase(host, ai),
    condenseDraftUseCase: new CondenseDraftUseCase(host, ai),
    expandDraftUseCase: new ExpandDraftUseCase(host, ai),
    generateAllDraftsUseCase: new GenerateAllDraftsUseCase(host, repositories, {
      generateDraftUseCase,
      reviseAfterGenerateGate,
      sceneRunReporter,
      usageMeter,
    }),
    generateDraftUseCase,
    generateSceneBeatsUseCase: new GenerateSceneBeatsUseCase(host, ai, repositories),
    generateStoryStateUseCase: new GenerateStoryStateUseCase(host, ai, repositories),
    renameSceneUseCase: new RenameSceneUseCase(host),
    moveSceneUseCase: new MoveSceneUseCase(host),
    removeSceneUseCase: new RemoveSceneUseCase(host),
    setSceneTargetLengthUseCase: new SetSceneTargetLengthUseCase(host),
    editSceneBeatUseCase: new EditSceneBeatUseCase(host),
    revisionPlanRecorder: new RevisionPlanRecorder(host),
    reviseAfterGenerateGate,
    draftHistoryArchiver: new DraftHistoryArchiver(host),
    reviseDraftUseCase,
    saveDraftEditUseCase: new SaveDraftEditUseCase(host),
  };
}
