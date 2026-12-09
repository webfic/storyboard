import type { InterviewDistillDraft } from '@storyboard/story-ai';
import {
  applyCardCollectProposals,
  cardCollectProposalId,
  serializeCard,
  shouldProposeCardCollect,
  type CardCollectProposal,
  type CardCollectProposalDraft,
  type InterviewAnswer,
  type InterviewAxis,
  type InterviewDistillExclusion,
  type InterviewRecord,
  type InterviewSessionSummary,
  type InterviewWorkingModel,
  type StoryboardCard,
} from '@storyboard/story-model';

import type { InterviewContext } from '#engine/application/interviews/interviewContextLoader';
import type { InterviewQuestionPlanner } from '#engine/application/interviews/interviewQuestionPlanner';
import { closeSessionRecords } from '#engine/application/interviews/interviewRecords';
import { collectAnsweredRelationSpeech } from '#engine/application/interviews/interviewRelationSpeech';
import type { IInterviewRepository } from '#engine/application/interviews/interviewRepository';
import type { InterviewSessionRequest } from '#engine/application/interviews/questionStrategy';
import type {
  ICardRepository,
  PlannedCardChanges,
} from '#engine/application/cards/cardRepositories';
import type { IStoryboardLogger } from '@storyboard/story-host';

type ProposalOutcome = Pick<InterviewSessionSummary, 'candidateCount' | 'excluded'>;

const noProposals: ProposalOutcome = { candidateCount: 0, excluded: [] };

interface PartitionedProposals {
  readonly kept: CardCollectProposal[];
  readonly alreadyOnCard: CardCollectProposal[];
}

const proposalAlreadyOnCardNote: string = '카드에 이미 같은 줄이 있습니다';

const unaccountedValueNote: string = '증류가 이 값으로 줄을 내지도, 뺀 까닭을 적지도 않았습니다';

const decidedValueWeightSuffix: RegExp = /\s*×\d+$/;

function normalizeDecidedValue(value: string): string {
  return value.replace(decidedValueWeightSuffix, '').replace(/\s+/g, ' ').trim();
}

function describeProposalAlreadyOnCard(proposal: CardCollectProposal): InterviewDistillExclusion {
  const text: string =
    proposal.kind === 'relationSpeech'
      ? `${proposal.target}: ${proposal.speech}`
      : 'value' in proposal && typeof proposal.value === 'string'
        ? proposal.value
        : proposal.kind;

  return { value: text, note: proposalAlreadyOnCardNote };
}

function describeRecordChoice(record: InterviewRecord, axes: readonly InterviewAxis[]): string | undefined {
  const axis: InterviewAxis | undefined = axes.find((candidate) => candidate.id === record.axisId);
  const answer: InterviewAnswer | undefined = record.answer;

  if (answer === undefined || answer.kind === 'skipped' || axis === undefined) {
    return undefined;
  }

  const valueId: string =
    answer.kind === 'chosen' ? (record.options[answer.index]?.valueId ?? '') : answer.valueId;
  const label: string = axis.values.find((value) => value.id === valueId)?.label ?? valueId;

  return `${record.situation} → ${axis.label}: ${label}`;
}

function writtenAnswers(records: readonly InterviewRecord[], axes: readonly InterviewAxis[]): string[] {
  return records.flatMap((record): string[] => {
    const answer: InterviewAnswer | undefined = record.answer;
    const axis: InterviewAxis | undefined = axes.find((candidate) => candidate.id === record.axisId);
    return answer?.kind === 'written' && axis !== undefined
      ? [`${record.situation} → ${axis.label}: ${answer.text}`]
      : [];
  });
}

function listDistillableCardLines(card: StoryboardCard): string[] {
  const fields: readonly (readonly [field: string, lines: readonly string[] | undefined])[] =
    card.type === 'character'
      ? [
          ['traits', card.traits],
          ['voice', card.voice],
          ['desire', card.desire],
          ['description', card.description],
        ]
      : [
          ['layout', card.layout],
          ['rules', card.rules],
          ['senses', card.senses],
          ['description', card.description],
        ];

  return fields.flatMap(([field, lines]) => (lines ?? []).map((line) => `${field}: ${line}`));
}

function dropDistilledSpeechToAnsweredPartners(
  distilledDrafts: readonly CardCollectProposalDraft[],
  relationDrafts: readonly CardCollectProposalDraft[],
): CardCollectProposalDraft[] {
  const answeredSpeechTargets: ReadonlySet<string> = new Set(
    relationDrafts.flatMap((draft) => (draft.kind === 'relationSpeech' ? [draft.target] : [])),
  );

  return distilledDrafts.filter(
    (draft) => !(draft.kind === 'relationSpeech' && answeredSpeechTargets.has(draft.target)),
  );
}

export interface InterviewDistillerDependencies {
  readonly logger: IStoryboardLogger;
  readonly cards: ICardRepository;
  readonly interviews: IInterviewRepository;
  readonly questionPlanner: InterviewQuestionPlanner;
  readonly proposalDraftsFrom: (distilled: InterviewDistillDraft) => CardCollectProposalDraft[];
}

export class InterviewDistiller {
  public constructor(private readonly dependencies: InterviewDistillerDependencies) {}

  public async finishSession(
    request: InterviewSessionRequest,
    loadedContext: InterviewContext,
  ): Promise<InterviewSessionSummary> {
    const context: InterviewContext = await this.closeSession(request, loadedContext);
    const { model } = context;
    const sessionRecords: readonly InterviewRecord[] = model.records.filter(
      (record) => record.sessionId === request.sessionId && record.answer !== undefined,
    );
    const answered: number = sessionRecords.filter((record) => record.answer?.kind !== 'skipped').length;
    const summary: Omit<InterviewSessionSummary, 'candidateCount' | 'excluded'> = {
      sessionId: request.sessionId,
      cardId: model.cardId,
      answered,
      skipped: sessionRecords.length - answered,
      ...this.dependencies.questionPlanner.describeAxisLeftovers(context, sessionRecords),
    };

    if (answered === 0) {
      return { ...summary, ...noProposals };
    }

    return { ...summary, ...(await this.proposeFromAnswers(request, context)) };
  }

  public async distillWhenDue(request: InterviewSessionRequest, context: InterviewContext): Promise<InterviewContext> {
    const answersSinceDistill: number = context.model.records
      .slice(context.model.distilledThrough)
      .filter((record) => record.answer !== undefined && record.answer.kind !== 'skipped').length;
    if (answersSinceDistill < context.tuning.distillEveryAnswers) {
      return context;
    }

    const outcome: ProposalOutcome = await this.proposeFromAnswers(request, context);
    const hasDistilled: boolean = outcome.candidateCount > 0 || outcome.excluded.length > 0;
    if (hasDistilled) {
      const excludedCount: string = outcome.excluded.length > 0 ? ` · 제외 ${outcome.excluded.length}건` : '';
      this.dependencies.logger.info(`중간 정제: 카드 제안 ${outcome.candidateCount}건${excludedCount}`);
    }

    return { ...context, model: { ...context.model, distilledThrough: context.model.records.length } };
  }

  private async proposeFromAnswers(
    request: InterviewSessionRequest,
    context: InterviewContext,
  ): Promise<ProposalOutcome> {
    const { model } = context;
    const decidedLines: string[] = this.decidedTallyLines(context);
    const relationDrafts: CardCollectProposalDraft[] = this.relationSpeechProposals(context);
    if (decidedLines.length === 0 && relationDrafts.length === 0) {
      return noProposals;
    }

    const distilled: InterviewDistillDraft | undefined =
      decidedLines.length === 0 ? undefined : await this.distill(context, decidedLines);
    const proposals: PartitionedProposals = this.partitionProposals(
      distilled,
      relationDrafts,
      context.card,
      model.records,
    );
    const excluded: InterviewDistillExclusion[] = [
      ...(distilled?.excluded ?? []),
      ...this.listUnaccountedValues(context, distilled),
      ...proposals.alreadyOnCard.map(describeProposalAlreadyOnCard),
    ];
    if (proposals.kept.length > 0) {
      await this.writeCandidates(request, context, proposals.kept, excluded);
    }
    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, { ...model, distilledThrough: model.records.length });

    return { candidateCount: proposals.kept.length, excluded };
  }

  private async closeSession(request: InterviewSessionRequest, context: InterviewContext): Promise<InterviewContext> {
    const model: InterviewWorkingModel = closeSessionRecords(context.model, request.sessionId);
    await this.dependencies.interviews.saveWorkingModel(request.workspaceRoot, model);

    return { ...context, model };
  }

  private listUnaccountedValues(
    context: InterviewContext,
    distilled: InterviewDistillDraft | undefined,
  ): InterviewDistillExclusion[] {
    if (distilled === undefined) {
      return [];
    }

    const accounted: ReadonlySet<string> = new Set(
      [...distilled.coveredValues, ...distilled.excluded.map((exclusion) => exclusion.value)].map(normalizeDecidedValue),
    );

    return this.decidedValueLabels(context)
      .filter((value) => !accounted.has(normalizeDecidedValue(value)))
      .map((value): InterviewDistillExclusion => ({ value, note: unaccountedValueNote }));
  }

  private decidedValueLabels(context: InterviewContext): string[] {
    const { model, tuning, axes } = context;

    return axes.flatMap((axis) =>
      Object.entries(model.tallies[axis.id] ?? {})
        .filter(([, weight]) => weight >= tuning.distillMinimumWeight)
        .map(([valueId]) => `${axis.label}: ${axis.values.find((value) => value.id === valueId)?.label ?? valueId}`),
    );
  }

  private decidedTallyLines(context: InterviewContext): string[] {
    const { model, tuning, axes } = context;

    return axes.flatMap((axis) =>
      Object.entries(model.tallies[axis.id] ?? {})
        .filter(([, weight]) => weight >= tuning.distillMinimumWeight)
        .map(([valueId, weight]) => {
          const label: string = axis.values.find((value) => value.id === valueId)?.label ?? valueId;
          return `${axis.label}: ${label} ×${weight}`;
        }),
    );
  }

  private distill(context: InterviewContext, decidedLines: readonly string[]): Promise<InterviewDistillDraft> {
    const relationTargets: readonly string[] =
      context.card.type === 'character'
        ? (context.card.relations ?? []).map((relation) => relation.target)
        : [];

    return context.ai.distillInterview(
      {
        cardType: context.cardType,
        name: context.card.name,
        cardText: serializeCard(context.card),
        existingLines: listDistillableCardLines(context.card),
        summary: context.model.summary,
        tallies: decidedLines,
        choices: context.model.records
          .map((record) => describeRecordChoice(record, context.axes))
          .filter((line): line is string => line !== undefined),
        written: writtenAnswers(context.model.records, context.axes),
        relationTargets,
        minimumWeight: context.tuning.distillMinimumWeight,
      },
      { attribution: context.attribution },
    );
  }

  private async writeCandidates(
    request: InterviewSessionRequest,
    context: InterviewContext,
    changes: readonly CardCollectProposal[],
    excluded: readonly InterviewDistillExclusion[],
  ): Promise<void> {
    const proposed: StoryboardCard = applyCardCollectProposals(context.card, changes);
    const planned: PlannedCardChanges = await this.dependencies.cards.planCardChanges(
      request.workspaceRoot,
      proposed,
      { origin: 'interview', session: request.sessionId },
    );

    await this.dependencies.interviews.savePendingStatements(
      request.workspaceRoot,
      context.card.id,
      planned.statements,
      planned.header,
      excluded,
    );
  }

  private relationSpeechProposals(context: InterviewContext): CardCollectProposalDraft[] {
    return [...collectAnsweredRelationSpeech(context.model)].map(
      ([target, speech]): CardCollectProposalDraft => ({ kind: 'relationSpeech', target, speech }),
    );
  }

  private partitionProposals(
    distilled: InterviewDistillDraft | undefined,
    relationDrafts: readonly CardCollectProposalDraft[],
    card: StoryboardCard,
    sessionRecords: readonly InterviewRecord[],
  ): PartitionedProposals {
    const sourceScenes: string[] = [
      ...new Set(
        sessionRecords.flatMap((record) =>
          record.source.kind === 'beat' ? [record.source.sceneStem] : [],
        ),
      ),
    ];
    const distilledDrafts: CardCollectProposalDraft[] =
      distilled === undefined ? [] : this.dependencies.proposalDraftsFrom(distilled);
    const drafts: CardCollectProposalDraft[] = [
      ...relationDrafts,
      ...dropDistilledSpeechToAnsweredPartners(distilledDrafts, relationDrafts),
    ];

    const proposals: CardCollectProposal[] = drafts.map(
      (draft): CardCollectProposal =>
        ({ ...draft, id: cardCollectProposalId(draft), sourceScenes }) as CardCollectProposal,
    );

    return {
      kept: proposals.filter((proposal) => shouldProposeCardCollect(card, proposal)),
      alreadyOnCard: proposals.filter((proposal) => !shouldProposeCardCollect(card, proposal)),
    };
  }
}
