import type {
  InterviewClassificationDraft,
  InterviewQuestionDraft,
  InterviewUpdateDraft,
} from '@storyboard/story-ai';
import {
  relationSpeechAxisId,
  serializeCard,
  type InterviewAnswer,
  type InterviewAnswerInput,
  type InterviewAnswerOutcome,
  type InterviewAxis,
  type InterviewBeatSituation,
  type InterviewCardValues,
  type InterviewClassification,
  type InterviewConfirmation,
  type InterviewOption,
  type InterviewRecord,
  type InterviewTallies,
  type InterviewWorkingModel,
} from '@storyboard/story-model';

import { withValue } from '#engine/application/interviews/interviewAxisValues';
import type { InterviewContext } from '#engine/application/interviews/interviewContextLoader';
import {
  describeBeatSituation,
  unseenValueIds,
} from '#engine/application/interviews/interviewCoverage';
import type { RelationSpeechQuestionDraft } from '#engine/application/interviews/interviewQuestionWriter';
import {
  describeRecordAnswer,
  isRelationRecord,
} from '#engine/application/interviews/interviewRecords';
import { describeRelationSpeech } from '#engine/application/interviews/interviewRelationSpeech';
import type { IInterviewRepository } from '#engine/application/interviews/interviewRepository';
import type { InterviewTuning } from '#engine/application/interviews/interviewTuning';
import type {
  InterviewAnswerRequest,
  InterviewConfirmRequest,
  InterviewSessionRequest,
} from '#engine/application/interviews/questionStrategy';

function addTally(
  tallies: InterviewTallies,
  axisId: string,
  valueId: string,
  weight: number,
): InterviewTallies {
  const axisTallies: Readonly<Record<string, number>> = tallies[axisId] ?? {};

  return {
    ...tallies,
    [axisId]: { ...axisTallies, [valueId]: Math.max(0, (axisTallies[valueId] ?? 0) + weight) },
  };
}

function addCardValue(
  cardValues: InterviewCardValues | undefined,
  axes: readonly InterviewAxis[],
  axisId: string,
  value: { readonly id: string; readonly label: string },
): InterviewCardValues {
  const isKnownValue: boolean =
    axes.find((axis) => axis.id === axisId)?.values.some((existing) => existing.id === value.id) ?? false;
  if (isKnownValue) {
    return cardValues ?? {};
  }

  return { ...cardValues, [axisId]: [...(cardValues?.[axisId] ?? []), { id: value.id, label: value.label }] };
}

function removeCardValue(
  cardValues: InterviewCardValues | undefined,
  axisId: string,
  valueId: string,
): InterviewCardValues {
  return {
    ...cardValues,
    [axisId]: (cardValues?.[axisId] ?? []).filter((value) => value.id !== valueId),
  };
}

export interface InterviewAnswerRecorderDependencies {
  readonly interviews: IInterviewRepository;
  readonly now: () => Date;
}

export class InterviewAnswerRecorder {
  public constructor(private readonly dependencies: InterviewAnswerRecorderDependencies) {}

  public async recordAxisQuestion(
    request: InterviewSessionRequest,
    context: InterviewContext,
    draft: InterviewQuestionDraft,
    nextBeat: InterviewBeatSituation | undefined,
  ): Promise<InterviewRecord> {
    const record: InterviewRecord = this.toRecord(request.sessionId, context, draft, nextBeat);
    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, {
      ...context.model,
      records: [...context.model.records, record],
    });

    return record;
  }

  public async recordRelationQuestion(
    request: InterviewSessionRequest,
    context: InterviewContext,
    relationQuestion: RelationSpeechQuestionDraft,
  ): Promise<InterviewRecord> {
    const { target, targetName, draft } = relationQuestion;
    const record: InterviewRecord = {
      id: `${request.sessionId}-${context.model.records.length + 1}`,
      sessionId: request.sessionId,
      askedAt: this.dependencies.now().toISOString(),
      source: { kind: 'relation', target },
      axisId: relationSpeechAxisId,
      situation: `${targetName}에게`,
      question: draft.question,
      options: draft.options.map((text, index) => ({
        valueId: `speech-${index + 1}`,
        text,
        isExploration: false,
      })),
      isConfirmed: false,
    };
    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, {
      ...context.model,
      records: [...context.model.records, record],
    });

    return record;
  }

  public async recordAnswer(request: InterviewAnswerRequest, context: InterviewContext): Promise<InterviewAnswerOutcome> {
    const record: InterviewRecord = this.requireRecord(context.model, request.questionId);

    if (isRelationRecord(record)) {
      return this.answerRelation(request, context, record, request.answer);
    }

    const axis: InterviewAxis = this.requireAxis(context.axes, record.axisId);

    if (request.answer.kind === 'skipped') {
      const skipped: InterviewRecord = { ...record, answer: { kind: 'skipped' }, isConfirmed: true };
      await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, this.replaceRecord(context.model, skipped));
      return { isRebuilt: false, answeredCount: this.countAnswered(context.model, request.sessionId) + 1 };
    }

    if (request.answer.kind === 'chosen') {
      return this.answerChosen(request, context, record, axis, request.answer.index);
    }

    return this.answerWritten(request, context, record, axis, request.answer.text);
  }

  public async recordConfirmation(request: InterviewConfirmRequest, context: InterviewContext): Promise<void> {
    const record: InterviewRecord = this.requireRecord(context.model, request.questionId);
    const answer: InterviewAnswer | undefined = record.answer;
    if (answer === undefined || answer.kind !== 'written') {
      return;
    }

    const confirmation: InterviewConfirmation = request.confirmation;
    const confirmed: { readonly id: string; readonly label: string } =
      confirmation.kind === 'value'
        ? {
            id: confirmation.valueId,
            label:
              this.requireAxis(context.axes, record.axisId).values.find(
                (value) => value.id === confirmation.valueId,
              )?.label ?? confirmation.valueId,
          }
        : { id: confirmation.id, label: confirmation.label };
    const isRenamedNewValue: boolean = answer.isNewValue && confirmed.id !== answer.valueId;
    const keptCardValues: InterviewCardValues | undefined = isRenamedNewValue
      ? removeCardValue(context.model.cardValues, record.axisId, answer.valueId)
      : context.model.cardValues;
    const movedTallies: InterviewTallies = addTally(
      addTally(context.model.tallies, record.axisId, answer.valueId, -context.tuning.writtenWeight),
      record.axisId,
      confirmed.id,
      context.tuning.writtenWeight,
    );

    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, {
      ...this.replaceRecord(context.model, {
        ...record,
        answer: {
          ...answer,
          valueId: confirmed.id,
          isNewValue: confirmed.id === answer.valueId ? answer.isNewValue : confirmation.kind === 'newValue',
        },
        isConfirmed: true,
      }),
      tallies: movedTallies,
      cardValues: addCardValue(keptCardValues, context.axes, record.axisId, confirmed),
    });
  }

  private toRecord(
    sessionId: string,
    context: InterviewContext,
    draft: InterviewQuestionDraft,
    nextBeat: InterviewBeatSituation | undefined,
  ): InterviewRecord {
    const axis: InterviewAxis = this.requireAxis(context.axes, draft.axisId);

    return {
      id: `${sessionId}-${context.model.records.length + 1}`,
      sessionId,
      askedAt: this.dependencies.now().toISOString(),
      source:
        nextBeat === undefined
          ? { kind: 'offBeat' }
          : { kind: 'beat', sceneStem: nextBeat.sceneStem, beatIndex: nextBeat.beatIndex },
      axisId: axis.id,
      situation: nextBeat === undefined ? draft.question : describeBeatSituation(nextBeat),
      question: draft.question,
      options: this.markExploration(draft, axis, context.model.tallies, context.tuning),
      isConfirmed: false,
    };
  }

  private async answerRelation(
    request: InterviewAnswerRequest,
    context: InterviewContext,
    record: InterviewRecord,
    input: InterviewAnswerInput,
  ): Promise<InterviewAnswerOutcome> {
    const answer: InterviewAnswer =
      input.kind === 'written'
        ? { kind: 'written', text: input.text, valueId: 'written', isNewValue: false }
        : input.kind === 'chosen'
          ? { kind: 'chosen', index: input.index }
          : { kind: 'skipped' };
    if (answer.kind === 'chosen' && record.options[answer.index] === undefined) {
      throw new Error(`선택지 ${answer.index + 1} 은 없습니다.`);
    }

    await this.dependencies.interviews.saveWorkingModel(
      request.workspaceRoot,
      this.replaceRecord(context.model, { ...record, answer, isConfirmed: true }),
    );

    return {
      isRebuilt: false,
      answeredCount: this.countAnswered(context.model, request.sessionId) + (answer.kind === 'skipped' ? 0 : 1),
    };
  }

  private async answerChosen(
    request: InterviewAnswerRequest,
    context: InterviewContext,
    record: InterviewRecord,
    axis: InterviewAxis,
    index: number,
  ): Promise<InterviewAnswerOutcome> {
    const option: InterviewOption | undefined = record.options[index];
    if (option === undefined) {
      throw new Error(`선택지 ${index + 1} 은 없습니다.`);
    }

    const answered: InterviewRecord = { ...record, answer: { kind: 'chosen', index }, isConfirmed: true };
    const update: InterviewUpdateDraft | undefined = await context.ai.updateInterviewModel(
      {
        cardType: context.cardType,
        name: context.card.name,
        summary: context.model.summary,
        relationSpeech: describeRelationSpeech(context),
        axis,
        situation: record.situation,
        question: record.question,
        options: record.options,
        answer: option.text,
        isWritten: false,
      },
      { attribution: context.attribution },
    );

    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, {
      ...this.replaceRecord(context.model, answered),
      summary: update?.summary ?? context.model.summary,
      tallies: addTally(context.model.tallies, axis.id, option.valueId, context.tuning.chosenWeight),
      writtenStreak: 0,
    });

    return { isRebuilt: false, answeredCount: this.countAnswered(context.model, request.sessionId) + 1 };
  }

  private async answerWritten(
    request: InterviewAnswerRequest,
    context: InterviewContext,
    record: InterviewRecord,
    axis: InterviewAxis,
    text: string,
  ): Promise<InterviewAnswerOutcome> {
    const update: InterviewUpdateDraft | undefined = await context.ai.updateInterviewModel(
      {
        cardType: context.cardType,
        name: context.card.name,
        summary: context.model.summary,
        relationSpeech: describeRelationSpeech(context),
        axis,
        situation: record.situation,
        question: record.question,
        options: record.options,
        answer: text,
        isWritten: true,
      },
      { attribution: context.attribution },
    );
    const classification: InterviewClassification = this.classify(update, axis);
    const classifiedValue: { readonly id: string; readonly label: string } = {
      id: classification.valueId,
      label: classification.valueLabel,
    };
    const axes: InterviewAxis[] = withValue(context.axes, axis.id, classifiedValue);
    const writtenStreak: number = context.model.writtenStreak + 1;
    const shouldRebuild: boolean = writtenStreak >= context.tuning.rebuildAfterWrittenStreak;
    const answered: InterviewRecord = {
      ...record,
      answer: {
        kind: 'written',
        text,
        valueId: classification.valueId,
        isNewValue: classification.isNewValue,
      },
      isConfirmed: false,
    };
    const updatedModel: InterviewWorkingModel = {
      ...this.replaceRecord(context.model, answered),
      summary: update?.summary ?? context.model.summary,
      tallies: addTally(context.model.tallies, axis.id, classification.valueId, context.tuning.writtenWeight),
      writtenStreak: shouldRebuild ? 0 : writtenStreak,
      cardValues: addCardValue(context.model.cardValues, context.axes, axis.id, classifiedValue),
    };
    const rebuiltSummary: string | undefined = shouldRebuild
      ? await this.rebuildSummary(context, axes, updatedModel, record, text)
      : undefined;

    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, {
      ...updatedModel,
      summary: rebuiltSummary ?? updatedModel.summary,
    });

    return {
      classification,
      isRebuilt: rebuiltSummary !== undefined,
      answeredCount: this.countAnswered(context.model, request.sessionId) + 1,
    };
  }

  private async rebuildSummary(
    context: InterviewContext,
    axes: readonly InterviewAxis[],
    model: InterviewWorkingModel,
    record: InterviewRecord,
    answerText: string,
  ): Promise<string | undefined> {
    const rebuilt: InterviewUpdateDraft | undefined = await context.ai.updateInterviewModel(
      {
        cardType: context.cardType,
        name: context.card.name,
        summary: model.summary,
        relationSpeech: describeRelationSpeech(context),
        axis: this.requireAxis(axes, record.axisId),
        situation: record.situation,
        question: record.question,
        options: record.options,
        answer: answerText,
        isWritten: false,
        rebuild: {
          cardText: serializeCard(context.card),
          records: model.records
            .map((entry) => describeRecordAnswer(entry, axes))
            .filter((line): line is string => line !== undefined),
        },
      },
      { attribution: context.attribution },
    );

    return rebuilt?.summary;
  }

  private classify(update: InterviewUpdateDraft | undefined, axis: InterviewAxis): InterviewClassification {
    const classification: InterviewClassificationDraft | undefined = update?.classification;

    if (classification?.kind === 'newValue') {
      return { valueId: classification.id, valueLabel: classification.label, isNewValue: true };
    }

    const valueId: string = classification?.kind === 'value' ? classification.valueId : (axis.values[0]?.id ?? 'unclassified');
    const valueLabel: string = axis.values.find((value) => value.id === valueId)?.label ?? valueId;

    return { valueId, valueLabel, isNewValue: false };
  }

  private markExploration(
    draft: InterviewQuestionDraft,
    axis: InterviewAxis,
    tallies: InterviewTallies,
    tuning: InterviewTuning,
  ): InterviewOption[] {
    const unseen: readonly string[] = unseenValueIds(tallies, axis);
    const hasTallies: boolean = Object.keys(tallies[axis.id] ?? {}).length > 0;
    let explorationBudget: number = hasTallies ? tuning.explorationOptions : 0;

    return draft.options.map((option) => {
      const isExploration: boolean = explorationBudget > 0 && unseen.includes(option.valueId);
      if (isExploration) {
        explorationBudget -= 1;
      }

      return { valueId: option.valueId, text: option.text, isExploration };
    });
  }

  private replaceRecord(model: InterviewWorkingModel, record: InterviewRecord): InterviewWorkingModel {
    return {
      ...model,
      records: model.records.map((existing) => (existing.id === record.id ? record : existing)),
    };
  }

  private requireRecord(model: InterviewWorkingModel, questionId: string): InterviewRecord {
    const record: InterviewRecord | undefined = model.records.find((entry) => entry.id === questionId);
    if (record === undefined) {
      throw new Error(`질문 ${questionId} 을 찾을 수 없습니다.`);
    }

    return record;
  }

  private requireAxis(axes: readonly InterviewAxis[], axisId: string): InterviewAxis {
    const axis: InterviewAxis | undefined = axes.find((candidate) => candidate.id === axisId);
    if (axis === undefined) {
      throw new Error(`축 ${axisId} 을 찾을 수 없습니다.`);
    }

    return axis;
  }

  private countAnswered(model: InterviewWorkingModel, sessionId: string): number {
    return model.records.filter(
      (record) => record.sessionId === sessionId && record.answer !== undefined,
    ).length;
  }
}
