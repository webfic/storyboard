import { curlDialogueQuotes } from '#drafts/pipeline/dialogueQuotes';
import { isAnswerLostAtOutputLimit, rewriteParagraphs } from '#drafts/pipeline/paragraphRewrites';
import {
  findWithheldAddressTermsUsed,
  formatWithheldAddressFact,
  formatWithheldAddressInstruction,
  planRevisionWithheldAddressTerms,
} from '@storyboard/story-model';
import {
  AiProviderError,
  isTimeoutErrorCode,
  buildRevisionInstructions,
  countBlockingIssues,
  defaultCallLimits,
  findSmallerCallLimit,
  scoreCritique,
  shouldPassRevise,
  type CallLimits,
  type ContinuityIssueLike,
  type CritiqueScore,
  type DraftCritiqueIssue,
  type StyleDirective,
  type UsageAttribution,
} from '@storyboard/story-contracts';
import { findBrokenHangulSpans, findRareHangulSyllableSpans } from '#drafts/pipeline/brokenHangul';
import {
  CallTurns,
  type AiProviderRegistry,
  type DraftRevisionAnswer,
  type DraftRevisionInput,
  type GenerateTextOptions,
  type StoryboardAiService,
} from '@storyboard/story-ai';

import { runCallsTogetherAfterFirst } from '#drafts/pipeline/parallelCalls';
import {
  sendAgainWhenSlow,
  type ReviewCheckCallOptions,
  type SendReviewCheck,
} from '#drafts/pipeline/slowReviewCheck';
import { resolveSceneGenerationTuning } from '#drafts/pipeline/sceneGenerationTuning';
import { findNarratorPhraseOveruse, toNarratorPhraseIssue } from '#drafts/pipeline/narratorPhrases';
import { findStatedCountMismatches, toStatedCountIssue } from '#drafts/pipeline/statedCounts';
import {
  validateDraftCandidate,
  type DraftCandidateRejectionReason,
  type DraftCandidateValidation,
} from '#drafts/pipeline/draftCandidateValidation';
import {
  adaptContinuityIssues,
  adaptCritiqueIssues,
  buildScopedInstructions,
  routeReviewIssues,
  type ReviewIssue,
  type ReviewRouting,
  type RoutingCharacter,
} from '#drafts/pipeline/reviewRouting';
import {
  copiesNeighbourSeam,
  extractSectionSeams,
  joinDraftSections,
  locateQuoteSection,
  locateQuoteSections,
  replaceSectionText,
  splitDraftSections,
  type DraftSections,
  type DraftSectionSplitOptions,
  type SectionSeams,
} from '#drafts/pipeline/revisionSections';

export interface ReviseLoopCharacter extends RoutingCharacter {
  readonly name: string;
}

export interface ReviseLoopContext {
  readonly format: DraftRevisionInput['format'];
  readonly intent: string;
  readonly beats: readonly string[];
  readonly factLines: readonly string[];
  readonly secretLines?: readonly string[];
  readonly castProfileLines: readonly string[];
  readonly characterNames: readonly string[];
  readonly characterCards: readonly string[];
  readonly styleConstraints: readonly string[];
  readonly qualityCriteria: readonly string[];
  readonly styleDirective: StyleDirective | undefined;
  readonly characters: readonly ReviseLoopCharacter[];
  readonly targetLength?: number;
  readonly coinedAddressTerms?: readonly string[];
}

export interface ReviseSeedIssues {
  readonly continuityIssues: readonly ContinuityIssueLike[];
  readonly critiqueIssues: readonly DraftCritiqueIssue[];
}

export interface ReviseLoopOptions {
  readonly aiService: StoryboardAiService;
  readonly registry: AiProviderRegistry;
  readonly attribution: UsageAttribution;
  readonly loopContext: ReviseLoopContext;
  readonly body: string;
  readonly maxIterations: number;
  readonly reviseScoreThreshold: number;
  readonly maxCompressionPercent: number;
  readonly sectionMaxChars?: number;
  readonly narratorPhraseSceneLimit?: number;
  readonly callLimits?: CallLimits;
  readonly onProgress?: (message: string) => void;
  readonly onChecksSent?: () => void;
  readonly shouldCancel?: () => boolean;
  readonly seedIssues?: ReviseSeedIssues;
  readonly onRound?: (round: ReviseRound) => void;
  readonly onSectionJudged?: (judgement: SectionRevisionJudgement) => void;
}

export interface SectionRevisionJudgement {
  readonly round: number;
  readonly section: number;
  readonly originalText: string;
  readonly candidateText: string;
  readonly rejectionReason?: DraftCandidateRejectionReason;
}

export interface ReviseLoopFailure {
  readonly stage: 'check' | 'revise';
  readonly kind: 'timeout' | 'provider';
  readonly message: string;
}

export interface ReviseRound {
  readonly round: number;
  readonly continuityIssues: readonly ContinuityIssueLike[];
  readonly consistencyIssues?: readonly ContinuityIssueLike[];
  readonly critiqueIssues: readonly DraftCritiqueIssue[];
  readonly blocking: number;
  readonly passed: boolean;
  readonly instructions: readonly string[];
  readonly rewrite?: {
    readonly plannedSections: readonly number[];
    readonly acceptedSections: readonly number[];
    readonly rejectedSections: readonly SectionRejection[];
  };
  readonly failure?: ReviseLoopFailure;
}

export interface ReviseLoopResult {
  readonly body: string;
  readonly passed: boolean;
  readonly revisionCount: number;
  readonly remainingBlocking: number;
  readonly cancelled: boolean;
  readonly instructions: readonly string[];
  readonly preservedOriginal: boolean;
  readonly rejection?: {
    readonly reason: DraftCandidateRejectionReason;
    readonly originalLength: number;
    readonly candidateLength: number;
  };
  readonly failure?: ReviseLoopFailure;
  readonly rounds: readonly ReviseRound[];
}

const consistencyReasonPrefix: string = '본문 안의 모순';

function labelConsistencyIssue(issue: ContinuityIssueLike): ContinuityIssueLike {
  return { ...issue, reason: `${consistencyReasonPrefix} — ${issue.reason}` };
}

function addsBrokenHangul(originalText: string, candidateText: string): boolean {
  const addsLoneJamo: boolean =
    findBrokenHangulSpans(candidateText).length > findBrokenHangulSpans(originalText).length;
  const addsRareSyllable: boolean =
    findRareHangulSyllableSpans(candidateText, originalText).length > 0;
  return addsLoneJamo || addsRareSyllable;
}

function addsNeighbourSeamCopy(
  originalText: string,
  candidateText: string,
  seams: SectionSeams,
): boolean {
  return copiesNeighbourSeam(candidateText, seams) && !copiesNeighbourSeam(originalText, seams);
}

function toReviseLoopFailure(stage: ReviseLoopFailure['stage'], error: unknown): ReviseLoopFailure {
  if (!(error instanceof AiProviderError)) {
    throw error;
  }

  return {
    stage,
    kind: isTimeoutErrorCode(error.code) ? 'timeout' : 'provider',
    message: error.message,
  };
}

function buildSectionInstructions(
  continuityIssues: readonly ContinuityIssueLike[],
  critiqueIssues: readonly DraftCritiqueIssue[],
  characters: readonly ReviseLoopCharacter[],
): string[] {
  const reviewIssues: ReviewIssue[] = [
    ...adaptContinuityIssues(continuityIssues),
    ...adaptCritiqueIssues(critiqueIssues, characters),
  ];
  const routing: ReviewRouting = routeReviewIssues(reviewIssues);
  const cardNameById: Map<string, string> = new Map(
    characters.map((character) => [character.id, character.name] as const),
  );

  const scoped: string[] = routing.groups.flatMap((group) =>
    buildScopedInstructions(group, (cardId) => cardNameById.get(cardId)),
  );

  return [
    ...scoped,
    ...(routing.global.length > 0
      ? buildRevisionInstructions(continuityIssues, critiqueIssues)
      : []),
  ];
}

export interface SectionRevisionPlan {
  readonly section: number;
  readonly instructions: readonly string[];
}

export function planSectionRevisions(
  body: string,
  continuityIssues: readonly ContinuityIssueLike[],
  critiqueIssues: readonly DraftCritiqueIssue[],
  characters: readonly ReviseLoopCharacter[],
  splitOptions: DraftSectionSplitOptions = {},
): SectionRevisionPlan[] {
  const { sections } = splitDraftSections(body, splitOptions);
  const continuityBySection: ContinuityIssueLike[][] = sections.map(
    (): ContinuityIssueLike[] => [],
  );
  const critiqueBySection: DraftCritiqueIssue[][] = sections.map((): DraftCritiqueIssue[] => []);

  const assign = <T>(buckets: T[][], issue: T, located: readonly number[]): void => {
    for (const [bucketIndex, bucket] of buckets.entries()) {
      if (located.length === 0 || located.includes(bucketIndex)) {
        bucket.push(issue);
      }
    }
  };
  const locateFirst = (quote: string | undefined): number[] => {
    const index: number | undefined = locateQuoteSection(sections, quote);
    return index === undefined ? [] : [index];
  };

  continuityIssues.forEach((issue) =>
    assign(continuityBySection, issue, locateFirst(issue.original)),
  );
  critiqueIssues.forEach((issue) =>
    assign(
      critiqueBySection,
      issue,
      issue.category === 'repetition'
        ? locateQuoteSections(sections, issue.excerpt)
        : locateFirst(issue.excerpt),
    ),
  );

  return sections.flatMap((_, section) => {
    const sectionContinuity: ContinuityIssueLike[] = continuityBySection[section] ?? [];
    const sectionCritique: DraftCritiqueIssue[] = critiqueBySection[section] ?? [];

    if (sectionContinuity.length === 0 && sectionCritique.length === 0) {
      return [];
    }

    return [
      {
        section,
        instructions: buildSectionInstructions(sectionContinuity, sectionCritique, characters),
      },
    ];
  });
}

interface ReviewCheckResults {
  continuityIssues: Awaited<ReturnType<StoryboardAiService['checkContinuity']>>;
  consistencyIssues: Awaited<ReturnType<StoryboardAiService['checkConsistency']>>;
  critiqueIssues: Awaited<ReturnType<StoryboardAiService['critiqueDraft']>>;
}

type ReviewCheckSenders = {
  readonly [Check in keyof ReviewCheckResults]: (
    callOptions: ReviewCheckCallOptions,
  ) => Promise<ReviewCheckResults[Check]>;
};

interface ReviewEvaluation {
  blocking: number;
  instructions: string[];
  passed: boolean;
}

function evaluateReviewResult(
  continuityIssues: readonly ContinuityIssueLike[],
  critiqueIssues: readonly DraftCritiqueIssue[],
  threshold: number,
): ReviewEvaluation {
  const blocking: number = countBlockingIssues(continuityIssues, critiqueIssues);
  const instructions: string[] = buildRevisionInstructions(continuityIssues, critiqueIssues);
  const score: CritiqueScore = scoreCritique(critiqueIssues);
  const highContinuityCount: number = continuityIssues.filter(
    (issue) => issue.severity === 'high',
  ).length;

  const passed: boolean = shouldPassRevise({
    blocking,
    score: score.overall,
    threshold,
    highContinuityCount,
  });

  return { blocking, instructions, passed };
}

export interface SectionRejection {
  readonly section: number;
  readonly reason: DraftCandidateRejectionReason;
  readonly originalLength: number;
  readonly candidateLength: number;
}

interface SectionRevisionOutcome {
  readonly body: string;
  readonly acceptedSections: readonly number[];
  readonly rejectedSections: readonly SectionRejection[];
  readonly failure?: ReviseLoopFailure;
}

function summarizeRejection(
  rejected: readonly SectionRejection[],
): NonNullable<ReviseLoopResult['rejection']> {
  return {
    reason: rejected[0]?.reason ?? 'empty',
    originalLength: rejected.reduce((sum, item) => sum + item.originalLength, 0),
    candidateLength: rejected.reduce((sum, item) => sum + item.candidateLength, 0),
  };
}

class ReviseLoopState {
  private body: string;
  private revisionCount: number = 0;
  private blocking: number = 0;
  private passed: boolean = false;
  private lastInstructions: string[] = [];
  private rejection: ReviseLoopResult['rejection'];
  private failure: ReviseLoopFailure | undefined;
  private readonly rounds: ReviseRound[] = [];

  public constructor(private readonly options: ReviseLoopOptions) {
    this.body = options.body;
  }

  public getBody(): string {
    return this.body;
  }

  public getRevisionCount(): number {
    return this.revisionCount;
  }

  public getNextRoundNumber(): number {
    return this.revisionCount + 1;
  }

  public hasFailure(): boolean {
    return this.failure !== undefined;
  }

  public endRound(round: ReviseRound): void {
    this.rounds.push(round);
    this.options.onRound?.(round);
  }

  public recordCheckFailure(round: number, failure: ReviseLoopFailure): void {
    this.failure = failure;
    this.endRound({
      round,
      continuityIssues: [],
      critiqueIssues: [],
      blocking: this.blocking,
      passed: false,
      instructions: [],
      failure,
    });
  }

  public recordReview(review: ReviewEvaluation): void {
    this.blocking = review.blocking;
    this.lastInstructions = review.instructions;
  }

  public markPassed(): void {
    this.passed = true;
  }

  public recordRewrite(
    checkedRound: ReviseRound,
    plans: readonly SectionRevisionPlan[],
    applied: SectionRevisionOutcome,
  ): void {
    this.failure = applied.failure;
    this.endRound({
      ...checkedRound,
      rewrite: {
        plannedSections: plans.map((plan) => plan.section),
        acceptedSections: applied.acceptedSections,
        rejectedSections: applied.rejectedSections,
      },
      ...(this.failure === undefined ? {} : { failure: this.failure }),
    });
  }

  public recordRejectedRewrite(rejectedSections: readonly SectionRejection[]): void {
    if (rejectedSections.length > 0 && this.failure === undefined) {
      this.rejection = summarizeRejection(rejectedSections);
    }
  }

  public acceptRevision(body: string): void {
    this.body = body;
    this.revisionCount += 1;
  }

  public toResult(isCancelled: boolean): ReviseLoopResult {
    return {
      body: this.body,
      passed: this.passed,
      revisionCount: this.revisionCount,
      remainingBlocking: this.blocking,
      cancelled: isCancelled,
      instructions: this.lastInstructions,
      preservedOriginal: this.rejection !== undefined,
      rejection: this.rejection,
      ...(this.failure === undefined ? {} : { failure: this.failure }),
      rounds: this.rounds,
    };
  }
}

class SectionRevisionTally {
  private readonly sections: string[];
  private readonly acceptedSections: number[] = [];
  private readonly rejectedSections: SectionRejection[] = [];
  private failure: ReviseLoopFailure | undefined;

  public constructor(private readonly split: DraftSections) {
    this.sections = [...split.sections];
  }

  public getSection(section: number): string {
    return this.sections[section] ?? '';
  }

  public acceptSection(section: number, text: string): void {
    this.sections[section] = text;
    this.acceptedSections.push(section);
  }

  public addRejection(rejection: SectionRejection): void {
    this.rejectedSections.push(rejection);
  }

  public recordFailure(failure: ReviseLoopFailure): void {
    this.failure ??= failure;
  }

  public hasFailure(): boolean {
    return this.failure !== undefined;
  }

  public toOutcome(): SectionRevisionOutcome {
    return {
      body: joinDraftSections({ sections: this.sections, separators: this.split.separators }),
      acceptedSections: [...this.acceptedSections].sort((left, right) => left - right),
      rejectedSections: [...this.rejectedSections].sort((left, right) => left.section - right.section),
      ...(this.failure === undefined ? {} : { failure: this.failure }),
    };
  }
}

export class ReviseLoop {
  private roundInProgress: number = 0;

  public constructor(private readonly options: ReviseLoopOptions) {}

  public async run(): Promise<ReviseLoopResult> {
    const state: ReviseLoopState = new ReviseLoopState(this.options);

    while (!this.isCancelled()) {
      const shouldContinue: boolean = await this.runRound(state);
      if (!shouldContinue) {
        break;
      }
    }

    return state.toResult(this.isCancelled());
  }

  private isCancelled(): boolean {
    return this.options.shouldCancel?.() ?? false;
  }

  private async runRound(state: ReviseLoopState): Promise<boolean> {
    const round: number = state.getNextRoundNumber();
    this.options.onProgress?.(`검사 중 (${round}/${this.options.maxIterations + 1})…`);

    let checked: ReviewCheckResults;
    try {
      const checks: Promise<ReviewCheckResults> = this.runReviewChecks(state.getBody());
      this.options.onChecksSent?.();
      checked = await checks;
    } catch (error) {
      state.recordCheckFailure(round, toReviseLoopFailure('check', error));
      return false;
    }

    const checkedRound: ReviseRound = this.reviewCheckedDraft(state, round, checked);

    if (checkedRound.passed) {
      state.markPassed();
      state.endRound(checkedRound);
      return false;
    }

    if (state.getRevisionCount() >= this.options.maxIterations || this.isCancelled()) {
      state.endRound(checkedRound);
      return false;
    }

    return this.reviseCheckedDraft(state, checkedRound);
  }

  private reviewCheckedDraft(
    state: ReviseLoopState,
    round: number,
    checked: ReviewCheckResults,
  ): ReviseRound {
    const seed: ReviseSeedIssues | undefined =
      state.getRevisionCount() === 0 ? this.options.seedIssues : undefined;
    const consistencyIssues: ContinuityIssueLike[] = [
      ...checked.consistencyIssues,
      ...findStatedCountMismatches(state.getBody()).map(toStatedCountIssue),
    ].map(labelConsistencyIssue);
    const continuityIssues: ContinuityIssueLike[] = [
      ...checked.continuityIssues,
      ...(seed?.continuityIssues ?? []),
      ...consistencyIssues,
    ];
    const critiqueIssues: DraftCritiqueIssue[] = [
      ...checked.critiqueIssues,
      ...(seed?.critiqueIssues ?? []),
      ...this.findNarratorPhraseIssues(state.getBody()),
    ];
    const review: ReviewEvaluation = evaluateReviewResult(
      continuityIssues,
      critiqueIssues,
      this.options.reviseScoreThreshold,
    );
    state.recordReview(review);

    return {
      round,
      continuityIssues,
      consistencyIssues,
      critiqueIssues,
      blocking: review.blocking,
      passed: review.passed,
      instructions: review.instructions,
    };
  }

  private findNarratorPhraseIssues(body: string): DraftCritiqueIssue[] {
    return findNarratorPhraseOveruse({
      body,
      voice: this.options.loopContext.styleDirective?.narration?.voice ?? [],
      limit:
        this.options.narratorPhraseSceneLimit ??
        resolveSceneGenerationTuning().narratorPhraseSceneLimit,
    }).map(toNarratorPhraseIssue);
  }

  private async reviseCheckedDraft(
    state: ReviseLoopState,
    checkedRound: ReviseRound,
  ): Promise<boolean> {
    const { round } = checkedRound;
    const { maxIterations } = this.options;
    this.roundInProgress = round;
    this.options.onProgress?.(`재작성 중 (${round}/${maxIterations})…`);

    const plans: SectionRevisionPlan[] = planSectionRevisions(
      state.getBody(),
      checkedRound.continuityIssues,
      checkedRound.critiqueIssues,
      this.options.loopContext.characters,
      this.sectionSplitOptions(),
    );
    if (plans.length === 0) {
      state.endRound(checkedRound);
      return false;
    }

    const applied: SectionRevisionOutcome = await this.applySectionRevisions(
      plans,
      state.getBody(),
      (done, total) =>
        this.options.onProgress?.(`재작성 중 (${round}/${maxIterations}) · 구간 ${done}/${total}…`),
    );
    state.recordRewrite(checkedRound, plans, applied);

    if (applied.acceptedSections.length === 0) {
      state.recordRejectedRewrite(applied.rejectedSections);
      return false;
    }

    state.acceptRevision(applied.body);
    return !state.hasFailure();
  }

  private sectionSplitOptions(): DraftSectionSplitOptions {
    return {
      maxSectionChars:
        this.options.sectionMaxChars ?? resolveSceneGenerationTuning().reviseSectionMaxChars,
    };
  }

  private async runReviewChecks(body: string): Promise<ReviewCheckResults> {
    const { aiService, registry, attribution, loopContext } = this.options;
    const addressFact: string | undefined = formatWithheldAddressFact(
      (loopContext.coinedAddressTerms ?? []).filter((term) => body.includes(term)),
    );
    const continuityFacts: string[] = [
      ...loopContext.factLines,
      ...loopContext.castProfileLines,
      ...(addressFact === undefined ? [] : [addressFact]),
    ];

    return await this.runChecksTogether({
      continuityIssues: (callOptions) =>
        aiService.checkContinuity(body, continuityFacts, {
          providerId: registry.getTaskProvider('continuityCheck'),
          attribution,
          ...(loopContext.secretLines === undefined ? {} : { secrets: loopContext.secretLines }),
          ...callOptions,
        }),
      consistencyIssues: (callOptions) =>
        aiService.checkConsistency(body, continuityFacts, {
          providerId: registry.getTaskProvider('draftConsistency'),
          attribution,
          ...callOptions,
        }),
      critiqueIssues: (callOptions) =>
        aiService.critiqueDraft(
          {
            body,
            intent: loopContext.intent,
            beats: loopContext.beats,
            characters: loopContext.characterNames,
            characterCards: loopContext.characterCards,
            facts: loopContext.factLines,
            styleConstraints: loopContext.styleConstraints,
            qualityCriteria: loopContext.qualityCriteria,
            styleDirective: loopContext.styleDirective,
          },
          { providerId: registry.getTaskProvider('draftCritique'), attribution, ...callOptions },
        ),
    });
  }

  private async runChecksTogether(checks: ReviewCheckSenders): Promise<ReviewCheckResults> {
    const turns: CallTurns = new CallTurns(() => this.countChecksTogether());
    const failures: unknown[] = [];
    const isAnswerStillWanted = (): boolean => failures.length === 0 && !this.isCancelled();
    const sendInTurn = async <Answer>(send: SendReviewCheck<Answer>): Promise<Answer> =>
      await turns.run(async () => {
        if (failures.length > 0) {
          throw failures[0];
        }

        try {
          return await sendAgainWhenSlow(send, isAnswerStillWanted);
        } catch (error) {
          failures.push(error);
          throw error;
        }
      });

    const [continuityIssues, consistencyIssues, critiqueIssues] = await Promise.all([
      sendInTurn(checks.continuityIssues),
      sendInTurn(checks.consistencyIssues),
      sendInTurn(checks.critiqueIssues),
    ]);

    return { continuityIssues, consistencyIssues, critiqueIssues };
  }

  private countChecksTogether(): number {
    const { registry } = this.options;

    return findSmallerCallLimit(this.callLimits(), [
      registry.getTaskProvider('continuityCheck'),
      registry.getTaskProvider('draftConsistency'),
      registry.getTaskProvider('draftCritique'),
    ]);
  }

  private callLimits(): CallLimits {
    return this.options.callLimits ?? defaultCallLimits;
  }

  private async applySectionRevisions(
    plans: readonly SectionRevisionPlan[],
    currentBody: string,
    onSection: (done: number, total: number) => void,
  ): Promise<SectionRevisionOutcome> {
    const split: DraftSections = splitDraftSections(currentBody, this.sectionSplitOptions());
    const tally: SectionRevisionTally = new SectionRevisionTally(split);
    const withheldBySection: string[][] = planRevisionWithheldAddressTerms({
      body: currentBody,
      sections: split.sections,
      terms: this.options.loopContext.coinedAddressTerms ?? [],
    });
    const seamChars: number = this.measureOneBeatLength(currentBody);
    let startedCount: number = 0;

    const { stage: callsTogether }: CallLimits = this.callLimits();
    await runCallsTogetherAfterFirst(plans, callsTogether, async (plan): Promise<void> => {
      if (this.isCancelled() || tally.hasFailure()) {
        return;
      }

      startedCount += 1;
      onSection(startedCount, plans.length);

      await this.reviseSection(
        plan,
        currentBody,
        tally,
        withheldBySection[plan.section] ?? [],
        extractSectionSeams(split.sections, plan.section, seamChars),
      );
    });

    return tally.toOutcome();
  }

  private measureOneBeatLength(currentBody: string): number {
    const beatCount: number = this.options.loopContext.beats.length;
    return beatCount === 0 ? 0 : Math.round(currentBody.length / beatCount);
  }

  private async reviseSection(
    plan: SectionRevisionPlan,
    currentBody: string,
    tally: SectionRevisionTally,
    withheldTerms: readonly string[],
    seams: SectionSeams,
  ): Promise<void> {
    const original: string = tally.getSection(plan.section);
    const originalText: string = original.trim();
    let answer: DraftRevisionAnswer;
    try {
      answer = await this.requestSectionRevision(plan, originalText, withheldTerms, seams);
    } catch (error) {
      if (isAnswerLostAtOutputLimit(error)) {
        tally.addRejection({
          section: plan.section,
          reason: 'truncated',
          originalLength: originalText.length,
          candidateLength: 0,
        });
        return;
      }

      tally.recordFailure(toReviseLoopFailure('revise', error));
      return;
    }
    const candidate: string = answer.text;
    const validation: DraftCandidateValidation = this.judgeSectionAnswer(
      originalText,
      answer,
      currentBody,
      withheldTerms,
      seams,
    );

    this.options.onSectionJudged?.({
      round: this.roundInProgress,
      section: plan.section,
      originalText,
      candidateText: candidate,
      ...(validation.accepted ? {} : { rejectionReason: validation.reason ?? 'empty' }),
    });

    if (!validation.accepted) {
      tally.addRejection({
        section: plan.section,
        reason: validation.reason ?? 'empty',
        originalLength: originalText.length,
        candidateLength: validation.candidateLength,
      });
      return;
    }

    const isUnchanged: boolean = candidate === originalText;
    if (!isUnchanged) {
      tally.acceptSection(plan.section, replaceSectionText(original, candidate));
    }
  }

  private async requestSectionRevision(
    plan: SectionRevisionPlan,
    originalText: string,
    withheldTerms: readonly string[],
    seams: SectionSeams,
  ): Promise<DraftRevisionAnswer> {
    const { aiService, registry, attribution, loopContext } = this.options;
    const addressInstruction: string | undefined = formatWithheldAddressInstruction(withheldTerms);
    const input: DraftRevisionInput = {
      body: originalText,
      format: loopContext.format,
      instructions: [
        ...plan.instructions,
        ...(addressInstruction === undefined ? [] : [addressInstruction]),
      ],
      intent: loopContext.intent,
      beats: loopContext.beats,
      facts: loopContext.factLines,
      characterCards: loopContext.characterCards,
      ...seams,
    };
    const options: GenerateTextOptions = {
      providerId: registry.getTaskProvider('draftRevision'),
      attribution,
      traceTag: { revisionSectionIndex: plan.section + 1, attempt: this.roundInProgress },
    };

    const rewrittenByParagraph: string | undefined = await this.requestParagraphRewrites(
      input,
      options,
    );
    const revised: DraftRevisionAnswer =
      rewrittenByParagraph === undefined
        ? await aiService.reviseDraft(input, options)
        : { text: rewrittenByParagraph, isTruncated: false };

    return { ...revised, text: curlDialogueQuotes(revised.text) };
  }

  private async requestParagraphRewrites(
    input: DraftRevisionInput,
    options: GenerateTextOptions,
  ): Promise<string | undefined> {
    const { body, ...context } = input;

    return await rewriteParagraphs(
      body,
      async (numbered) =>
        await this.options.aiService.reviseDraftParagraphs({ ...context, ...numbered }, options),
    );
  }

  private judgeSectionAnswer(
    originalText: string,
    answer: DraftRevisionAnswer,
    currentBody: string,
    withheldTerms: readonly string[],
    seams: SectionSeams,
  ): DraftCandidateValidation {
    const validation: DraftCandidateValidation = this.validateSectionCandidate(
      originalText,
      answer.text,
      currentBody,
    );

    if (answer.isTruncated) {
      return { ...validation, accepted: false, reason: 'truncated' };
    }

    if (addsBrokenHangul(originalText, answer.text)) {
      return { ...validation, accepted: false, reason: 'broken-hangul' };
    }

    if (addsNeighbourSeamCopy(originalText, answer.text, seams)) {
      return { ...validation, accepted: false, reason: 'neighbour-copied' };
    }

    return findWithheldAddressTermsUsed(answer.text, withheldTerms).length > 0
      ? { ...validation, accepted: false, reason: 'early-address' }
      : validation;
  }

  private validateSectionCandidate(
    originalText: string,
    candidate: string,
    currentBody: string,
  ): DraftCandidateValidation {
    const { loopContext, maxCompressionPercent } = this.options;
    const sectionTarget: number | undefined =
      loopContext.targetLength === undefined || currentBody.length === 0
        ? undefined
        : Math.round((loopContext.targetLength * originalText.length) / currentBody.length);

    return validateDraftCandidate(originalText, candidate, {
      maxCompressionPercent,
      ...(sectionTarget === undefined ? {} : { targetLength: sectionTarget }),
    });
  }
}

const rejectionReasonLabels: Record<DraftCandidateRejectionReason, string> = {
  empty: '빈 결과',
  'meta-response': '설명문',
  'too-short': '분량 미달',
  'not-shorter': '줄지 않음',
  'scene-breaks-changed': '장면 구분 변경',
  truncated: '출력 한도에서 잘림',
  'broken-hangul': '깨진 한글이 새로 생김',
  'early-address': '아직 붙지 않은 호칭',
  'neighbour-copied': '이웃 구간 복사',
};

export function describeReviseRound(round: ReviseRound): string {
  const highContinuity: number = round.continuityIssues.filter(
    (issue) => issue.severity === 'high',
  ).length;
  const consistency: readonly ContinuityIssueLike[] = round.consistencyIssues ?? [];
  const highConsistency: number = consistency.filter((issue) => issue.severity === 'high').length;
  const continuityOnly: number = round.continuityIssues.length - consistency.length;
  const parts: string[] = [
    `검사 ${round.round}: 연속성 ${continuityOnly}건(높음 ${highContinuity - highConsistency}) · 내부 모순 ${consistency.length}건(높음 ${highConsistency}) · 비평 ${round.critiqueIssues.length}건 · 차단 ${round.blocking}`,
  ];

  if (round.passed) {
    parts.push('통과');
  }

  if (round.rewrite) {
    const { plannedSections, acceptedSections, rejectedSections } = round.rewrite;
    const rejected: string = rejectedSections
      .map(
        (item) =>
          `${item.section + 1}구간 ${rejectionReasonLabels[item.reason]}(${item.candidateLength}/${item.originalLength}자)`,
      )
      .join(', ');
    parts.push(
      `재작성 ${plannedSections.length}구간 중 ${acceptedSections.length}구간 반영${rejected.length > 0 ? `, 기각: ${rejected}` : ''}`,
    );
  }

  if (round.failure) {
    parts.push(`중단: ${round.failure.message}`);
  }

  return parts.join(' → ');
}
