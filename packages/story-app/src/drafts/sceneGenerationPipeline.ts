import { ActBeatsStage, AttributeDialogueStage, BuildPersonasStage, CheckBackgroundFactsStage, CollectVoiceSamplesStage, DescribeBackgroundStage, DraftSkeletonStage, ExpandSectionStage, type ISceneStage, listSceneCoordinates, LocateSkeletonBeatsStage, PolishDialogueStage, ProofreadDraftStage, type RunSceneGenerationPipelineInput, type RunSceneGenerationPipelineResult, SceneGenerationRun, type SceneStageWarning, segmentBeatNumbers } from '@storyboard/story-drafts';
import { resolveScenePipelinePlan } from '#app/drafts/sceneStageCatalog';
import type { SceneDialogueRecord, SceneWarning } from '@storyboard/story-model';
import type { SceneStageId } from '@storyboard/story-contracts';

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

const stageAfterDraft: SceneStageId = 'attributeDialogue';

const stagesThatOverlap: readonly ReadonlySet<SceneStageId>[] = [
  new Set<SceneStageId>(['buildPersonas', 'describeBackground', 'checkBackgroundFacts']),
  new Set<SceneStageId>(['draftSkeleton', 'polishDialogue']),
];

type StageOutcome =
  | { readonly ok: true; readonly warnings: readonly SceneStageWarning[] }
  | { readonly ok: false; readonly error: unknown };

interface StartedStage {
  readonly id: SceneStageId;
  readonly canNextStart: Promise<boolean>;
  readonly outcome: Promise<StageOutcome>;
}

function groupOverlappingStages(stages: readonly SceneStageId[]): readonly (readonly SceneStageId[])[] {
  const groups: SceneStageId[][] = [];

  for (const stage of stages) {
    const previousGroup: SceneStageId[] | undefined = groups.at(-1);
    const isBesidePrevious: boolean =
      previousGroup !== undefined &&
      stagesThatOverlap.some((overlap) => [...previousGroup, stage].every((id) => overlap.has(id)));
    if (previousGroup !== undefined && isBesidePrevious) {
      previousGroup.push(stage);
    } else {
      groups.push([stage]);
    }
  }

  return groups;
}

function workingTextLength(run: SceneGenerationRun): number {
  const workingText: string = [run.draftBody, run.polishedText, run.skeleton].find((text) => text.length > 0) ?? '';
  return workingText.length;
}

export class SceneGenerationPipeline {
  private readonly sceneRun: SceneGenerationRun;
  private readonly plan: readonly SceneStageId[];

  public constructor(private readonly input: RunSceneGenerationPipelineInput) {
    this.sceneRun = SceneGenerationRun.create(input);
    this.plan = input.stages ?? resolveScenePipelinePlan();
  }

  public async writeDraft(): Promise<RunSceneGenerationPipelineResult> {
    const run: SceneGenerationRun = this.sceneRun;
    const restoredWarnings: readonly SceneStageWarning[] = run.checkpoints.restoreInto(run);

    this.input.observer?.onPlan(this.plan, run.wording.timetable, run.wording.castNames);
    const warnings: readonly SceneStageWarning[] = [
      ...restoredWarnings,
      ...(await this.runStages(this.plan.filter((stage) => stage !== stageAfterDraft))),
    ];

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
      ...(run.dialoguePolish === undefined ? {} : { dialoguePolish: run.dialoguePolish }),
    };
  }

  public async attributeDialogue(): Promise<SceneDialogueRecord | undefined> {
    await this.runStages(this.plan.filter((stage) => stage === stageAfterDraft));

    return this.sceneRun.dialogueRecord;
  }

  private async runStages(stages: readonly SceneStageId[]): Promise<readonly SceneStageWarning[]> {
    const run: SceneGenerationRun = this.sceneRun;
    const unfinishedStages: SceneStageId[] = [];
    for (const stage of stages) {
      if (run.checkpoints.isFinished(stage)) {
        run.report({ kind: 'stage-reused', subject: stage });
      } else {
        unfinishedStages.push(stage);
      }
    }

    const warnings: SceneStageWarning[] = [];
    for (const group of groupOverlappingStages(unfinishedStages)) {
      warnings.push(...(await this.finishInPlanOrder(await this.startStages(group))));
    }

    return warnings;
  }

  private async startStages(group: readonly SceneStageId[]): Promise<readonly StartedStage[]> {
    const started: StartedStage[] = [];

    for (const id of group) {
      const stage: StartedStage = this.startStage(id);
      started.push(stage);
      if (!(await stage.canNextStart)) {
        break;
      }
    }

    return started;
  }

  private startStage(id: SceneStageId): StartedStage {
    let answerNextStart: (canStart: boolean) => void = () => undefined;
    const canNextStart: Promise<boolean> = new Promise<boolean>((resolve) => {
      answerNextStart = resolve;
    });
    if (sceneStages[id].runBesideNextStage === undefined) {
      answerNextStart(true);
    }

    return { id, canNextStart, outcome: this.settleStage(id, answerNextStart) };
  }

  private async settleStage(
    id: SceneStageId,
    answerNextStart: (canStart: boolean) => void,
  ): Promise<StageOutcome> {
    const { observer } = this.input;
    const stageWarnings: SceneWarning[] = [];
    const work = async (): Promise<void> => {
      await this.runMeasuredStage(id, stageWarnings);
      answerNextStart(true);
      await sceneStages[id].runBesideNextStage?.(this.sceneRun);
    };

    try {
      await (observer === undefined ? work() : observer.runStage(id, work));
      return { ok: true, warnings: stageWarnings.map((warning) => ({ ...warning, stage: id })) };
    } catch (error) {
      answerNextStart(false);
      return { ok: false, error };
    }
  }

  private async runMeasuredStage(id: SceneStageId, stageWarnings: SceneWarning[]): Promise<void> {
    const run: SceneGenerationRun = this.sceneRun;
    const lengthBeforeStage: number = workingTextLength(run);

    await sceneStages[id].run(run, stageWarnings);

    for (const warning of stageWarnings) {
      run.report({ kind: 'warning', message: warning.message });
    }
    const lengthAfterStage: number = workingTextLength(run);
    if (lengthAfterStage !== lengthBeforeStage) {
      run.report({ kind: 'text-measured', lengths: { before: lengthBeforeStage, after: lengthAfterStage } });
    }
  }

  private async finishInPlanOrder(
    started: readonly StartedStage[],
  ): Promise<readonly SceneStageWarning[]> {
    const { checkpoints } = this.sceneRun;
    const warnings: SceneStageWarning[] = [];

    for (const { id, outcome } of started) {
      const settled: StageOutcome = await outcome;
      if (!settled.ok) {
        await Promise.all(started.map((stage) => stage.outcome));
        throw settled.error;
      }

      warnings.push(...settled.warnings);
      await checkpoints.finishStage(this.sceneRun, id, settled.warnings);
    }

    return warnings;
  }
}
