import { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import { ActBeatsStage } from '#drafts/pipeline/scene/stages/actBeats';
import { AttributeDialogueStage } from '#drafts/pipeline/scene/stages/attributeDialogue';
import { BuildPersonasStage } from '#drafts/pipeline/scene/stages/buildPersonas';
import { CheckBackgroundFactsStage } from '#drafts/pipeline/scene/stages/checkBackgroundFacts';
import { CollectVoiceSamplesStage } from '#drafts/pipeline/scene/stages/collectVoiceSamples';
import { DescribeBackgroundStage } from '#drafts/pipeline/scene/stages/describeBackground';
import { DraftSkeletonStage } from '#drafts/pipeline/scene/stages/draftSkeleton';
import { ExpandSectionStage } from '#drafts/pipeline/scene/stages/expandSection';
import { LocateSkeletonBeatsStage } from '#drafts/pipeline/scene/stages/locateSkeletonBeats';
import { PolishDialogueStage } from '#drafts/pipeline/scene/stages/polishDialogue';
import { ProofreadDraftStage } from '#drafts/pipeline/scene/stages/proofreadDraft';
import { listSceneCoordinates, segmentBeatNumbers } from '#drafts/pipeline/sceneCoordinates';
import type {
  RunSceneGenerationPipelineInput,
  RunSceneGenerationPipelineResult,
  SceneStageWarning,
  SceneWarning,
} from '#drafts/pipeline/sceneGenerationTypes';
import { resolveScenePipelinePlan } from '#drafts/pipeline/sceneStageCatalog';
import type { SceneStageId } from '@storyboard/story-model';

export const sceneStages: Readonly<Record<SceneStageId, ISceneStage>> = {
  buildPersonas: new BuildPersonasStage(),
  describeBackground: new DescribeBackgroundStage(),
  checkBackgroundFacts: new CheckBackgroundFactsStage(),
  collectVoiceSamples: new CollectVoiceSamplesStage(),
  draftSkeleton: new DraftSkeletonStage(),
  actBeats: new ActBeatsStage(),
  polishDialogue: new PolishDialogueStage(),
  locateSkeletonBeats: new LocateSkeletonBeatsStage(),
  expandSection: new ExpandSectionStage(),
  proofreadDraft: new ProofreadDraftStage(),
  attributeDialogue: new AttributeDialogueStage(),
};

function workingTextLength(run: SceneGenerationRun): number {
  const workingText: string = [run.draftBody, run.polishedText, run.skeleton].find((text) => text.length > 0) ?? '';
  return workingText.length;
}

export class SceneGenerationPipeline {
  public constructor(private readonly input: RunSceneGenerationPipelineInput) {}

  public async run(): Promise<RunSceneGenerationPipelineResult> {
    const run: SceneGenerationRun = SceneGenerationRun.create(this.input);
    const plan: readonly SceneStageId[] = this.input.stages ?? resolveScenePipelinePlan();
    const warnings: SceneStageWarning[] = [...run.checkpoints.restoreInto(run)];

    this.input.observer?.onPlan(plan);
    for (const stage of plan) {
      if (run.checkpoints.isFinished(stage)) {
        run.report({ kind: 'stage-reused', subject: stage });
        continue;
      }

      const stageWarnings: readonly SceneStageWarning[] = (await this.runObservedStage(stage, run)).map(
        (warning) => ({ ...warning, stage }),
      );
      warnings.push(...stageWarnings);
      await run.checkpoints.finishStage(run, stage, stageWarnings);
    }

    const beatSegments: readonly (readonly number[])[] | undefined = segmentBeatNumbers(
      run.sceneCoordinates,
    );

    return {
      draftBody: run.draftBody,
      skeleton: run.polishedText,
      sceneCoordinates: listSceneCoordinates(run.sceneCoordinates),
      skeletonFacts: run.skeletonFacts,
      warnings,
      ...(beatSegments === undefined ? {} : { beatSegments }),
      detectedCharacters: run.detectedCharacters,
      personasUsed: run.personasUsed,
      providers: run.providers,
      ...(run.dialogueRecord === undefined ? {} : { dialogueRecord: run.dialogueRecord }),
      ...(run.dialoguePolish === undefined ? {} : { dialoguePolish: run.dialoguePolish }),
    };
  }

  private async runObservedStage(
    id: SceneStageId,
    run: SceneGenerationRun,
  ): Promise<readonly SceneWarning[]> {
    this.input.observer?.onStageStart(id);
    const warningCountBeforeStage: number = run.warnings.length;
    run.checkpoints.beginStage(warningCountBeforeStage);
    const lengthBeforeStage: number = workingTextLength(run);

    try {
      await sceneStages[id].run(run);
    } catch (error) {
      this.input.observer?.onStageEnd(id, error);
      throw error;
    }

    const stageWarnings: readonly SceneWarning[] = run.warnings.slice(warningCountBeforeStage);
    for (const warning of stageWarnings) {
      run.report({ kind: 'warning', message: warning.message });
    }
    const lengthAfterStage: number = workingTextLength(run);
    if (lengthAfterStage !== lengthBeforeStage) {
      run.report({ kind: 'text-measured', lengths: { before: lengthBeforeStage, after: lengthAfterStage } });
    }
    this.input.observer?.onStageEnd(id);
    return stageWarnings;
  }
}

export async function runSceneGenerationPipeline(
  input: RunSceneGenerationPipelineInput,
): Promise<RunSceneGenerationPipelineResult> {
  return await new SceneGenerationPipeline(input).run();
}
