import type {
  InterviewAxis,
  InterviewBeatSituation,
  InterviewCardCoverage,
  InterviewRecord,
  InterviewSessionSummary,
} from '@storyboard/story-model';

import type { InterviewContext } from '#engine/application/interviews/interviewContextLoader';
import {
  collectBeatSituations,
  isAxisDecided,
  isAxisInSceneScope,
  listCardAnsweredAxisIds,
  listOpenAxes,
} from '#engine/application/interviews/interviewCoverage';
import { isRelationRecord } from '#engine/application/interviews/interviewRecords';

export interface InterviewQuestionPlan {
  readonly situation: InterviewBeatSituation | undefined;
  readonly axes: readonly InterviewAxis[];
}

interface BeatToAsk {
  readonly situation: InterviewBeatSituation;
  readonly axes: readonly InterviewAxis[];
}

function countSessionSkipsByAxis(sessionRecords: readonly InterviewRecord[]): Map<string, number> {
  const skipsByAxis: Map<string, number> = new Map<string, number>();
  for (const record of sessionRecords) {
    if (record.answer?.kind === 'skipped' && !isRelationRecord(record)) {
      skipsByAxis.set(record.axisId, (skipsByAxis.get(record.axisId) ?? 0) + 1);
    }
  }

  return skipsByAxis;
}

function findLastSkippedAxisId(sessionRecords: readonly InterviewRecord[]): string | undefined {
  const lastAnswered: InterviewRecord | undefined = [...sessionRecords]
    .reverse()
    .find((record) => record.answer !== undefined);

  return lastAnswered?.answer?.kind === 'skipped' ? lastAnswered.axisId : undefined;
}

function listCardSceneStems(context: InterviewContext): string[] {
  return [
    ...new Set(
      collectBeatSituations(context.card, context.scenes, context.situationOptions).map(
        (situation) => situation.sceneStem,
      ),
    ),
  ];
}

function isAxisTestedByAnyScene(context: InterviewContext, sceneStems: readonly string[], axisId: string): boolean {
  return sceneStems.some((sceneStem) => isAxisInSceneScope(context.sceneAxisScope, sceneStem, axisId));
}

export class InterviewQuestionPlanner {
  public planNextQuestion(
    context: InterviewContext,
    sessionRecords: readonly InterviewRecord[],
  ): InterviewQuestionPlan | undefined {
    const { tuning } = context;
    const openAxes: readonly InterviewAxis[] = this.listOpenAxesForSession(context, sessionRecords);
    const preferredAxes: readonly InterviewAxis[] = this.preferAxesOtherThanLastSkipped(openAxes, sessionRecords);
    const nextBeat: BeatToAsk | undefined =
      this.pickNextBeat(context, preferredAxes) ?? this.pickNextBeat(context, openAxes);
    const offBeatAxes: readonly InterviewAxis[] = this.listOffBeatAxes(context, preferredAxes, openAxes);
    const offBeatCount: number = sessionRecords.filter(
      (record) => record.source.kind === 'offBeat',
    ).length;
    const hasOffBeatRoom: boolean = context.isUntilDecided || offBeatCount < tuning.offBeatQuestionsPerSession;
    const canAskOffBeat: boolean = hasOffBeatRoom && offBeatAxes.length > 0;
    if (nextBeat === undefined && !canAskOffBeat) {
      return undefined;
    }

    return nextBeat ?? { situation: undefined, axes: offBeatAxes };
  }

  public pickRelationTarget(
    context: InterviewContext,
    options: { readonly shouldAskKnown: boolean },
  ): string | undefined {
    if (context.card.type !== 'character') {
      return undefined;
    }

    const asked: Set<string> = new Set(
      context.model.records.flatMap((record) =>
        record.source.kind === 'relation' ? [record.source.target] : [],
      ),
    );
    const present: Set<string> = new Set(
      context.scenes.flatMap((scene) => [
        ...(scene.card.characters ?? []),
        ...(scene.card.beats ?? []).flatMap((beat) => (typeof beat === 'string' ? [] : (beat.cast ?? []))),
      ]),
    );

    return (context.card.relations ?? [])
      .filter((relation) => options.shouldAskKnown || (relation.speech?.trim() ?? '').length === 0)
      .map((relation) => relation.target)
      .find((target) => !asked.has(target) && present.has(target));
  }

  public describeCoverage(context: InterviewContext): InterviewCardCoverage {
    const situations: InterviewBeatSituation[] = collectBeatSituations(context.card, context.scenes, context.situationOptions);

    return {
      cardId: context.card.id,
      cardType: context.cardType,
      name: context.card.name,
      hasWorkingModel: context.model.records.length > 0,
      openAxes: listOpenAxes(
        context.axes,
        context.model.tallies,
        context.tuning.distillMinimumWeight,
        situations,
        listCardAnsweredAxisIds(context.model, context.card),
        context.sceneAxisScope,
      ),
      upcomingSceneStems: [...new Set(context.scenes.map((scene) => scene.stem))],
    };
  }

  public describeAxisLeftovers(
    context: InterviewContext,
    sessionRecords: readonly InterviewRecord[],
  ): Pick<InterviewSessionSummary, 'undecidedAxisLabels' | 'waitingAxisLabels' | 'setAsideAxisLabels'> {
    const { model, tuning, axes } = context;
    const cardAnsweredAxisIds: ReadonlySet<string> = listCardAnsweredAxisIds(model, context.card);
    const setAsideAxisIds: ReadonlySet<string> = this.listSetAsideAxisIds(context, sessionRecords);
    const sceneStems: string[] = listCardSceneStems(context);
    const leftovers: InterviewAxis[] = axes.filter(
      (axis) => !cardAnsweredAxisIds.has(axis.id) && !isAxisDecided(model.tallies, axis.id, tuning.distillMinimumWeight),
    );
    const isWaiting = (axis: InterviewAxis): boolean =>
      !setAsideAxisIds.has(axis.id) && !isAxisTestedByAnyScene(context, sceneStems, axis.id);
    const isTouched = (axis: InterviewAxis): boolean =>
      model.tallies[axis.id] !== undefined || sessionRecords.some((record) => record.axisId === axis.id);

    return {
      undecidedAxisLabels: leftovers
        .filter((axis) => !setAsideAxisIds.has(axis.id) && !isWaiting(axis) && isTouched(axis))
        .map((axis) => axis.label),
      waitingAxisLabels: leftovers.filter(isWaiting).map((axis) => axis.label),
      setAsideAxisLabels: leftovers.filter((axis) => setAsideAxisIds.has(axis.id)).map((axis) => axis.label),
    };
  }

  private listOpenAxesForSession(
    context: InterviewContext,
    sessionRecords: readonly InterviewRecord[],
  ): InterviewAxis[] {
    const { model, tuning } = context;
    const cardAnsweredAxisIds: ReadonlySet<string> = listCardAnsweredAxisIds(model, context.card);
    const setAsideAxisIds: ReadonlySet<string> = this.listSetAsideAxisIds(context, sessionRecords);

    return context.axes.filter(
      (axis) =>
        !cardAnsweredAxisIds.has(axis.id) &&
        !setAsideAxisIds.has(axis.id) &&
        !isAxisDecided(model.tallies, axis.id, tuning.distillMinimumWeight),
    );
  }

  private listSetAsideAxisIds(context: InterviewContext, sessionRecords: readonly InterviewRecord[]): Set<string> {
    return new Set(
      [...countSessionSkipsByAxis(sessionRecords)]
        .filter(([, skips]) => skips >= context.tuning.skipsBeforeSetAside)
        .map(([axisId]) => axisId),
    );
  }

  private preferAxesOtherThanLastSkipped(
    openAxes: readonly InterviewAxis[],
    sessionRecords: readonly InterviewRecord[],
  ): readonly InterviewAxis[] {
    const lastSkippedAxisId: string | undefined = findLastSkippedAxisId(sessionRecords);
    const otherAxes: InterviewAxis[] = openAxes.filter((axis) => axis.id !== lastSkippedAxisId);

    return otherAxes.length > 0 ? otherAxes : openAxes;
  }

  private listOffBeatAxes(
    context: InterviewContext,
    preferredAxes: readonly InterviewAxis[],
    openAxes: readonly InterviewAxis[],
  ): readonly InterviewAxis[] {
    const sceneStems: string[] = listCardSceneStems(context);
    const isInScope = (axis: InterviewAxis): boolean => isAxisTestedByAnyScene(context, sceneStems, axis.id);
    const preferredInScope: InterviewAxis[] = preferredAxes.filter(isInScope);

    return preferredInScope.length > 0 ? preferredInScope : openAxes.filter(isInScope);
  }

  private pickNextBeat(
    context: InterviewContext,
    openAxes: readonly InterviewAxis[],
  ): BeatToAsk | undefined {
    const askedPairs: Set<string> = new Set(
      context.model.records.flatMap((record) =>
        record.source.kind === 'beat'
          ? [`${record.source.sceneStem}#${record.source.beatIndex}#${record.axisId}`]
          : [],
      ),
    );

    const askedPerBeat: Map<string, number> = new Map<string, number>();
    for (const pair of askedPairs) {
      const beatKey: string = pair.slice(0, pair.lastIndexOf('#'));
      askedPerBeat.set(beatKey, (askedPerBeat.get(beatKey) ?? 0) + 1);
    }

    let leastAsked: BeatToAsk | undefined;
    let leastAskedCount: number = Number.POSITIVE_INFINITY;
    for (const situation of collectBeatSituations(context.card, context.scenes, context.situationOptions)) {
      const beatKey: string = `${situation.sceneStem}#${situation.beatIndex}`;
      const axes: InterviewAxis[] = openAxes.filter(
        (axis) =>
          !askedPairs.has(`${beatKey}#${axis.id}`) &&
          isAxisInSceneScope(context.sceneAxisScope, situation.sceneStem, axis.id),
      );
      const askedCount: number = askedPerBeat.get(beatKey) ?? 0;
      if (axes.length > 0 && askedCount < leastAskedCount) {
        leastAsked = { situation, axes };
        leastAskedCount = askedCount;
      }
    }

    return leastAsked;
  }
}
