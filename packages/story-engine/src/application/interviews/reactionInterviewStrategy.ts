import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { WorkspaceScenes } from '#engine/persistence/bundles/workspaceScenes';
import type { WorkspaceCaches } from '#engine/persistence/cache/workspaceCaches';
import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { ICardSidebarRepository } from '#engine/application/cards/cardSidebarRepository';
import type { ISceneSidebarRepository } from '#engine/application/cards/sceneSidebarRepository';
import type {
  IProjectRepository,
  ISceneRepository,
} from '#engine/application/drafts/draftRepositories';
import type { IInterviewRepository } from '#engine/application/interviews/interviewRepository';
import type { INoteAbsorbRepository } from '#engine/application/notes/noteAbsorbRepository';
import type { IOutlineRepository } from '#engine/application/novel/novelPipelinePorts';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { IStoryboardLogger } from '#engine/ports/logger';
import type {
  InterviewAnswerRequest,
  InterviewConfirmRequest,
  InterviewOpenSession,
  InterviewOpenSessionStep,
  InterviewResumeRequest,
  InterviewSessionRequest,
  InterviewStartRequest,
  InterviewStartResult,
  IQuestionStrategy,
} from '#engine/application/interviews/questionStrategy';
import { InterviewAnswerRecorder } from '#engine/application/interviews/interviewAnswerRecorder';
import {
  InterviewContextLoader,
  type InterviewContext,
} from '#engine/application/interviews/interviewContextLoader';
import type { BeatSituationOptions } from '#engine/application/interviews/interviewCoverage';
import { InterviewDistiller } from '#engine/application/interviews/interviewDistiller';
import {
  InterviewQuestionPlanner,
  type InterviewQuestionPlan,
} from '#engine/application/interviews/interviewQuestionPlanner';
import {
  InterviewQuestionWriter,
  type RelationSpeechQuestionDraft,
} from '#engine/application/interviews/interviewQuestionWriter';
import { closeSessionRecords, isRelationRecord } from '#engine/application/interviews/interviewRecords';
import { failedResult } from '#engine/application/useCase';
import type { ConfigBridge, InterviewDistillDraft, InterviewQuestionDraft } from '@storyboard/story-ai';
import type {
  BibleSubjectKind,
  CardCollectProposalDraft,
  InterviewAnswer,
  InterviewAnswerOutcome,
  InterviewAxis,
  InterviewOpening,
  InterviewQuestion,
  InterviewRecord,
  InterviewSessionSummary,
  InterviewWorkingModel,
  StoryboardCard,
  StoryUri,
} from '@storyboard/story-model';

export type { InterviewContext } from '#engine/application/interviews/interviewContextLoader';
export type {
  InterviewAnswerRequest,
  InterviewConfirmRequest,
  InterviewOpenSession,
  InterviewOpenSessionStep,
  InterviewResumeRequest,
  InterviewSessionRequest,
  InterviewStartRequest,
  InterviewStartResult,
} from '#engine/application/interviews/questionStrategy';

const sessionIdTimestampDigits: number = 17;

function isAwaitingConfirmation(record: InterviewRecord): boolean {
  return record.answer?.kind === 'written' && !record.isConfirmed;
}

function countSessionAnswers(model: InterviewWorkingModel, sessionId: string): number {
  return model.records.filter(
    (record) => record.sessionId === sessionId && record.answer !== undefined && record.answer.kind !== 'skipped',
  ).length;
}

export interface ReactionInterviewStrategyDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly configBridge: ConfigBridge;
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly aiGateway: AiGateway;
  readonly sceneRepository: ISceneRepository;
  readonly sceneSidebar: ISceneSidebarRepository;
  readonly project: IProjectRepository;
  readonly outline: IOutlineRepository;
  readonly cardSidebar: ICardSidebarRepository;
  readonly noteAbsorb: INoteAbsorbRepository;
  readonly interviews: IInterviewRepository;
}

export abstract class ReactionInterviewStrategy implements IQuestionStrategy {
  protected abstract readonly cardKind: BibleSubjectKind;

  private readonly contextLoader: InterviewContextLoader;
  private readonly questionPlanner: InterviewQuestionPlanner;
  private readonly questionWriter: InterviewQuestionWriter;
  private readonly answerRecorder: InterviewAnswerRecorder;
  private readonly distiller: InterviewDistiller;

  public constructor(
    protected readonly dependencies: ReactionInterviewStrategyDependencies,
    private readonly now: () => Date = (): Date => new Date(),
  ) {
    this.contextLoader = new InterviewContextLoader({
      ...dependencies,
      now,
      situationOptionsFor: (workspaceRoot: StoryUri, card: StoryboardCard): Promise<BeatSituationOptions> =>
        this.situationOptionsFor(workspaceRoot, card),
    });
    this.questionPlanner = new InterviewQuestionPlanner();
    this.questionWriter = new InterviewQuestionWriter(dependencies);
    this.answerRecorder = new InterviewAnswerRecorder({ interviews: dependencies.interviews, now });
    this.distiller = new InterviewDistiller({
      ...dependencies,
      questionPlanner: this.questionPlanner,
      proposalDraftsFrom: (distilled: InterviewDistillDraft): CardCollectProposalDraft[] =>
        this.proposalDraftsFrom(distilled),
    });
  }

  protected async askPreludeQuestion(
    _request: InterviewSessionRequest,
    _context: InterviewContext,
  ): Promise<InterviewQuestion | undefined> {
    return undefined;
  }

  protected async situationOptionsFor(
    _workspaceRoot: StoryUri,
    _card: StoryboardCard,
  ): Promise<BeatSituationOptions> {
    return {};
  }

  protected abstract proposalDraftsFrom(distilled: InterviewDistillDraft): CardCollectProposalDraft[];

  public async start(request: InterviewStartRequest): Promise<InterviewStartResult> {
    try {
      const card: StoryboardCard | undefined = await this.resolveCard(request);
      if (card === undefined) {
        return {
          ok: false,
          kind: 'card-not-found',
          message: `카드 ${request.cardId} 를 찾을 수 없습니다.`,
        };
      }

      if (request.shouldResetAxes === true) {
        await this.dependencies.interviews.saveAxes(request.workspaceRoot, { version: 1 });
        await this.dependencies.interviews.deleteWorkingModels(request.workspaceRoot);
      }

      const sessionId: string = this.now().toISOString().replace(/[-:.TZ]/g, '').slice(0, sessionIdTimestampDigits);
      const context: InterviewContext = await this.contextLoader.loadContextForNewSession(
        request.workspaceRoot,
        card,
        request,
        sessionId,
      );

      return { ok: true, opening: await this.describeOpening(request.workspaceRoot, sessionId, context) };
    } catch (error) {
      this.dependencies.logger.error('Interview start failed', error);
      return failedResult(error);
    }
  }

  public async findOpenSession(request: InterviewResumeRequest): Promise<InterviewOpenSession | undefined> {
    const card: StoryboardCard | undefined = await this.resolveCard(request);
    const latest: InterviewRecord | undefined =
      card === undefined ? undefined : (await this.loadSavedModel(request.workspaceRoot, card.id))?.records.at(-1);
    const isOpen: boolean = latest !== undefined && (latest.answer === undefined || isAwaitingConfirmation(latest));
    if (card === undefined || latest === undefined || !isOpen) {
      return undefined;
    }

    const context: InterviewContext = await this.contextLoader.loadContext(
      request.workspaceRoot,
      card,
      request,
      latest.sessionId,
    );

    return {
      opening: await this.describeOpening(request.workspaceRoot, latest.sessionId, context),
      question: this.toQuestion(latest, context.axes),
      step: this.describeOpenStep(latest, context.axes),
      answeredCount: countSessionAnswers(context.model, latest.sessionId),
    };
  }

  public async abandon(request: InterviewSessionRequest): Promise<void> {
    const card: StoryboardCard | undefined = await this.resolveCard(request);
    const model: InterviewWorkingModel | undefined =
      card === undefined ? undefined : await this.loadSavedModel(request.workspaceRoot, card.id);
    if (model === undefined) {
      return;
    }

    await this.dependencies.interviews.saveWorkingModel(
      request.workspaceRoot,
      closeSessionRecords(model, request.sessionId),
    );
  }

  public async next(request: InterviewSessionRequest): Promise<InterviewQuestion | undefined> {
    const context: InterviewContext = await this.requireContext(request);
    const { model, tuning } = context;
    const sessionRecords: readonly InterviewRecord[] = model.records.filter(
      (record) => record.sessionId === request.sessionId,
    );
    const pending: InterviewRecord | undefined = sessionRecords.find(
      (record) => record.answer === undefined,
    );
    if (pending !== undefined) {
      return this.toQuestion(pending, context.axes);
    }
    const hasReachedQuestionCap: boolean =
      !context.isUntilDecided && sessionRecords.length >= tuning.maxQuestionsPerSession;
    if (hasReachedQuestionCap) {
      return undefined;
    }

    const prelude: InterviewQuestion | undefined = await this.askPreludeQuestion(request, context);
    if (prelude !== undefined) {
      return prelude;
    }

    const current: InterviewContext = context.isUntilDecided ? await this.distiller.distillWhenDue(request, context) : context;

    return this.askAxisQuestion(request, current, sessionRecords);
  }

  public async answer(request: InterviewAnswerRequest): Promise<InterviewAnswerOutcome> {
    return this.answerRecorder.recordAnswer(request, await this.requireContext(request));
  }

  public async confirm(request: InterviewConfirmRequest): Promise<void> {
    await this.answerRecorder.recordConfirmation(request, await this.requireContext(request));
  }

  public async finish(request: InterviewSessionRequest): Promise<InterviewSessionSummary> {
    return this.distiller.finishSession(request, await this.requireContext(request));
  }

  protected pickRelationTarget(
    context: InterviewContext,
    options: { readonly shouldAskKnown: boolean },
  ): string | undefined {
    return this.questionPlanner.pickRelationTarget(context, options);
  }

  protected async askRelationSpeech(
    request: InterviewSessionRequest,
    context: InterviewContext,
    target: string,
  ): Promise<InterviewQuestion | undefined> {
    const relationQuestion: RelationSpeechQuestionDraft | undefined =
      await this.questionWriter.draftRelationSpeechQuestion(request.workspaceRoot, context, target);
    if (relationQuestion === undefined) {
      return undefined;
    }

    const record: InterviewRecord = await this.answerRecorder.recordRelationQuestion(request, context, relationQuestion);

    return this.toQuestion(record, context.axes);
  }

  protected loadCards(workspaceRoot: StoryUri, kind: BibleSubjectKind): Promise<StoryboardCard[]> {
    return this.contextLoader.loadCards(workspaceRoot, kind);
  }

  private async askAxisQuestion(
    request: InterviewSessionRequest,
    context: InterviewContext,
    sessionRecords: readonly InterviewRecord[],
  ): Promise<InterviewQuestion | undefined> {
    const plan: InterviewQuestionPlan | undefined = this.questionPlanner.planNextQuestion(context, sessionRecords);
    if (plan === undefined) {
      return undefined;
    }

    const draft: InterviewQuestionDraft | undefined = await this.questionWriter.draftQuestion(
      context,
      plan.axes,
      plan.situation,
    );
    if (draft === undefined) {
      this.dependencies.logger.warn('인터뷰 질문을 만들지 못해 이 세션을 여기서 닫습니다.');
      return undefined;
    }

    const record: InterviewRecord = await this.answerRecorder.recordAxisQuestion(request, context, draft, plan.situation);

    return this.toQuestion(record, context.axes);
  }

  private async resolveCard(
    request: Pick<InterviewSessionRequest, 'workspaceRoot' | 'cardId' | 'card'>,
  ): Promise<StoryboardCard | undefined> {
    if (request.card !== undefined) {
      return request.card;
    }

    return await this.dependencies.noteAbsorb.loadCard(request.workspaceRoot, this.cardKind, request.cardId);
  }

  private async requireContext(request: InterviewSessionRequest): Promise<InterviewContext> {
    const card: StoryboardCard | undefined = await this.resolveCard(request);
    if (card === undefined) {
      throw new Error(`카드 ${request.cardId} 를 찾을 수 없습니다.`);
    }

    return this.contextLoader.loadContext(request.workspaceRoot, card, request, request.sessionId);
  }

  private loadSavedModel(workspaceRoot: StoryUri, cardId: string): Promise<InterviewWorkingModel | undefined> {
    return this.dependencies.interviews.loadWorkingModel(workspaceRoot, cardId);
  }

  private async describeOpening(
    workspaceRoot: StoryUri,
    sessionId: string,
    context: InterviewContext,
  ): Promise<InterviewOpening> {
    return {
      sessionId,
      cardId: context.card.id,
      cardType: context.cardType,
      name: context.card.name,
      coverage: this.questionPlanner.describeCoverage(context),
      isContractStale: await this.contextLoader.isContractStale(workspaceRoot, context),
      maxQuestions: context.tuning.maxQuestionsPerSession,
    };
  }

  private describeOpenStep(record: InterviewRecord, axes: readonly InterviewAxis[]): InterviewOpenSessionStep {
    const answer: InterviewAnswer | undefined = record.answer;
    if (answer === undefined || answer.kind !== 'written') {
      return { kind: 'answer' };
    }

    const axis: InterviewAxis | undefined = axes.find((candidate) => candidate.id === record.axisId);
    const label: string = axis?.values.find((value) => value.id === answer.valueId)?.label ?? answer.valueId;

    return {
      kind: 'confirm',
      classification: { valueId: answer.valueId, valueLabel: label, isNewValue: answer.isNewValue },
    };
  }

  private toQuestion(record: InterviewRecord, axes: readonly InterviewAxis[]): InterviewQuestion {
    const axis: InterviewAxis | undefined = axes.find((candidate) => candidate.id === record.axisId);
    const axisLabel: string = isRelationRecord(record)
      ? `호칭과 말투 · ${record.situation}`
      : (axis?.label ?? record.axisId);

    return {
      id: record.id,
      sessionId: record.sessionId,
      axisId: record.axisId,
      axisLabel,
      values: axis?.values ?? [],
      source: record.source,
      situation: record.situation,
      question: record.question,
      options: record.options,
    };
  }
}
