import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import { curlDialogueQuotes } from '#drafts/pipeline/dialogueQuotes';
import { FinishedSections } from '#drafts/pipeline/finishedSections';
import { insertParagraphs, rewriteParagraphs } from '#drafts/pipeline/paragraphRewrites';
import { runCallsTogether } from '#drafts/pipeline/parallelCalls';
import { extractSectionSeams } from '#drafts/pipeline/revisionSections';
import { listBeatTimes, weighViolations } from '#drafts/pipeline/scene/skeletonChecks';
import {
  countSceneBreakLines,
  restoreClosingSceneBreak,
  restoreSceneBreaks,
} from '#drafts/pipeline/sceneBreakPlan';
import {
  sectionPassageNumbers,
  sectionPlaces,
  sectionSceneCoordinates,
} from '#drafts/pipeline/sceneCoordinates';
import { splitDraftParagraphs, type ParagraphSpan } from '#drafts/pipeline/beatLocations';
import {
  beatsByParagraphFromCalls,
  beatsByParagraphFromStarts,
  sectionOwnBeatNumbers,
} from '#drafts/pipeline/skeletonBeats';
import {
  assertNotCancelled,
  buildGenerateOptions,
  withAttribution,
} from '#drafts/pipeline/sceneGenerationStages';
import type { ResolvedSceneGenerationTuning } from '#drafts/pipeline/sceneGenerationTuning';
import {
  planSectionCount,
  planSectionTargetLengths,
  extractSectionOpening,
  SECTION_OUTPUT_LIMIT,
  splitSkeletonIntoSections,
} from '#drafts/pipeline/sectionPlanning';
import { planSectionThreads } from '#drafts/pipeline/sectionThreads';
import {
  canFillByParagraph,
  canFixByParagraph,
  countRecapPhrases,
  describeThinExpansionSpots,
  findCatchphraseOveruse,
  findRunAheadDialogue,
  findThinExpansionSpots,
  trimRunAheadDialogue,
  validateExpandedSection,
  type SectionViolation,
} from '#drafts/pipeline/sectionValidation';
import type { SceneExpansionProgress } from '#drafts/pipeline/sceneGenerationTypes';
import {
  describeSentenceFrameBudget,
  planSectionSentenceFrameBudgets,
  type SentenceFrameBudget,
} from '#drafts/pipeline/sentenceFrames';
import { scopeBackgroundFacts } from '#drafts/pipeline/sectionBackgroundFacts';
import { selectSectionCastFacts } from '#drafts/pipeline/sectionCastFacts';
import type { GenerateTextOptions } from '@storyboard/story-ai';
import {
  type CatchphraseBudget,
  describeCatchphraseBudget,
  findBeatCoinedAddressTerms,
  planSectionCatchphraseBudgets,
  planSectionWithheldAddressTerms,
  type SceneWarning,
} from '@storyboard/story-model';
import {
  findSmallerCallLimit,
  formatBackgroundFactConflict,
  type SceneStageId,
  type StyleDirective,
  type TraceCallTag,
} from '@storyboard/story-contracts';
import {
  resolveCraftContract,
  type Background,
  type CraftContract,
  type SceneBeat,
} from '@storyboard/story-format';

export interface CheckedSectionText {
  readonly text: string;
  readonly violations: readonly SectionViolation[];
  readonly keptAttempt?: number;
}

export function backgroundFactLines(background: Background): string[] {
  const header: string = [background.time, background.weather]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(', ');

  return [
    ...(header.length > 0 ? [header] : []),
    ...(background.description ?? []),
    ...(background.senses ?? []),
    ...(background.layout ?? []),
    ...(background.rules ?? []),
  ].filter((line) => line.trim().length > 0);
}

export function restoreSectionBreaks(
  section: string,
  outcome: { readonly text: string; readonly violations: readonly SectionViolation[] },
): CheckedSectionText {
  if (!outcome.violations.some((violation) => violation.kind === 'scene-breaks')) {
    return outcome;
  }

  const restored: string | undefined = restoreSceneBreaks(section, outcome.text);
  if (restored === undefined || countSceneBreakLines(restored) !== countSceneBreakLines(section)) {
    return outcome;
  }

  return {
    text: restored,
    violations: [
      ...outcome.violations.filter((violation) => violation.kind !== 'scene-breaks'),
      {
        kind: 'scene-breaks',
        detail: `살붙임이 바꾼 장면 전환(---)을 뼈대 조각의 자리에 맞춰 되살렸습니다`,
      },
    ],
  };
}

export function sectionTargetLengths(
  styleDirective: StyleDirective | undefined,
  sections: readonly string[],
  outputLimit: number,
): number[] {
  const target: number = styleDirective?.targetWordCount ?? outputLimit * sections.length;
  return planSectionTargetLengths(sections, target, outputLimit);
}

export function trimRunAhead(
  skeleton: string,
  section: string,
  outcome: { readonly text: string; readonly violations: readonly SectionViolation[] },
  tuning: ResolvedSceneGenerationTuning,
): CheckedSectionText {
  if (!outcome.violations.some((violation) => violation.kind === 'runs-ahead')) {
    return outcome;
  }

  const lines: string[] = findRunAheadDialogue(skeleton, section, outcome.text, tuning);
  const trimmed: string = trimRunAheadDialogue(outcome.text, lines);
  if (trimmed === outcome.text) {
    return outcome;
  }

  return {
    text: trimmed,
    violations: [
      ...outcome.violations.filter((violation) => violation.kind !== 'runs-ahead'),
      {
        kind: 'runs-ahead',
        detail: `다음 구간의 대사를 앞당겨 쓴 끝부분 ${(outcome.text.length - trimmed.length).toLocaleString()}자를 잘라 냈습니다`,
      },
    ],
  };
}

interface SectionNeighbours {
  readonly previousSection: string | undefined;
  readonly isPreviousSectionUnseen: boolean;
  readonly nextSection: string | undefined;
}

interface SectionExpansionRequest extends SectionNeighbours {
  readonly sectionNumber: number;
  readonly beatNumbers: readonly number[];
  readonly section: string;
  readonly upcomingOpening: string | undefined;
  readonly targetLength: number;
  readonly backgroundFacts: readonly string[];
  readonly castFacts: readonly string[];
  readonly sceneCoordinates: readonly string[];
  readonly sectionPlaces: readonly string[];
  readonly catchphraseBudgets: readonly CatchphraseBudget[];
  readonly sentenceFrameBudget: SentenceFrameBudget | undefined;
  readonly withheldAddressTerms: readonly string[];
}

interface SectionExpansionPlan {
  readonly sections: string[];
  readonly threads: readonly (readonly number[])[];
  readonly targetLengths: number[];
  readonly coordinatesBySection: string[][];
  readonly placesBySection: string[][];
  readonly passageNumbersBySection: number[][];
  readonly beatNumbersBySection: readonly (readonly number[])[];
  readonly scenePlaces: string[];
  readonly backgroundFacts: string[];
  readonly castFactsBySection: string[][];
  readonly catchphraseBudgetsBySection: CatchphraseBudget[][];
  readonly sentenceFrameBudgetsBySection: (SentenceFrameBudget | undefined)[];
  readonly withheldAddressTermsBySection: string[][];
}

interface SectionExpansionWork {
  readonly run: SceneGenerationRun;
  readonly plan: SectionExpansionPlan;
  readonly finished: FinishedSections;
  readonly expandedLengths: Map<number, number>;
}

function describeBeatRange(beatNumbers: readonly number[]): string {
  const first: number | undefined = beatNumbers[0];
  const last: number | undefined = beatNumbers.at(-1);
  if (first === undefined || last === undefined) {
    return '';
  }

  return first === last ? ` (비트 ${first})` : ` (비트 ${first}–${last})`;
}

function describeExpansionSection(sectionNumber: number, beatNumbers: readonly number[]): string {
  return `살붙임 ${sectionNumber}구간${describeBeatRange(beatNumbers)}`;
}

function findSectionOwnBeats(run: SceneGenerationRun, sections: readonly string[]): readonly (readonly number[])[] {
  const paragraphs: readonly ParagraphSpan[] = splitDraftParagraphs(run.polishedText);
  const beatCount: number = run.context.scene.card?.beats?.length ?? 0;
  const fromStarts: readonly (readonly number[])[] | undefined =
    run.skeletonBeatStarts === undefined
      ? undefined
      : beatsByParagraphFromStarts(beatCount, paragraphs, run.skeletonBeatStarts);
  const beatsByParagraph: readonly (readonly number[])[] | undefined =
    fromStarts ?? beatsByParagraphFromCalls(run.skeletonCallParagraphs, paragraphs.length);

  return sectionOwnBeatNumbers(sections, beatsByParagraph) ?? sections.map(() => []);
}

interface SectionRules {
  readonly section: string;
  readonly backgroundFacts: readonly string[];
  readonly castFacts: readonly string[];
  readonly skeletonFacts: readonly string[];
  readonly sceneCoordinates: readonly string[];
  readonly catchphraseLimits: readonly string[];
  readonly sentenceFrameLimit?: string;
  readonly withheldAddressTerms: readonly string[];
}

interface SectionNarrationShare {
  readonly purpose?: string;
  readonly isLeanNarration: boolean;
}

interface SectionFixContext extends SectionRules {
  readonly reasons: readonly string[];
  readonly precedingText?: string;
  readonly followingText?: string;
}

interface SectionRetryHint {
  readonly retryReasons: string[];
  readonly isUnderLengthRetry: boolean;
  readonly textToFix: string | undefined;
  readonly textToFill: string | undefined;
}

interface RejectedSectionAttempt {
  readonly attemptNumber: number;
  readonly text: string;
  readonly violations: readonly SectionViolation[];
  readonly weight: number;
  readonly hasSevereViolation: boolean;
  readonly isUnderLength: boolean;
  readonly thinSpots: string | undefined;
}

interface RankedSectionText extends CheckedSectionText {
  readonly hasSevereViolation: boolean;
  readonly score: number;
  readonly distance: number;
}

function isRankedBefore(candidate: RankedSectionText, best: RankedSectionText): boolean {
  if (candidate.hasSevereViolation !== best.hasSevereViolation) {
    return !candidate.hasSevereViolation;
  }
  if (candidate.score !== best.score) {
    return candidate.score < best.score;
  }

  return candidate.distance < best.distance;
}

class SectionExpansionAttempts {
  private reasons: string[] = [];
  private isUnderLengthRetry: boolean = false;
  private textToFix: string | undefined;
  private textToFill: string | undefined;
  private hasAskedToFill: boolean = false;
  private best: RankedSectionText;

  public constructor(
    section: string,
    private readonly targetLength: number,
    private readonly lengthDistanceWeight: number,
  ) {
    this.best = {
      text: section,
      violations: [],
      hasSevereViolation: true,
      score: Number.POSITIVE_INFINITY,
      distance: Number.POSITIVE_INFINITY,
    };
  }

  public describeRetry(): SectionRetryHint {
    return {
      retryReasons: this.reasons,
      isUnderLengthRetry: this.isUnderLengthRetry,
      textToFix: this.textToFix,
      textToFill: this.textToFill,
    };
  }

  public recordRejected(attempt: RejectedSectionAttempt): void {
    const distance: number = Math.abs(attempt.text.length - this.targetLength);
    const distanceRatio: number = this.targetLength > 0 ? distance / this.targetLength : 0;
    const lengthPenalty: number = attempt.hasSevereViolation
      ? 0
      : distanceRatio * this.lengthDistanceWeight;
    const candidate: RankedSectionText = {
      keptAttempt: attempt.attemptNumber,
      text: attempt.text,
      violations: attempt.violations,
      hasSevereViolation: attempt.hasSevereViolation,
      score: attempt.weight + lengthPenalty,
      distance,
    };
    if (isRankedBefore(candidate, this.best)) {
      this.best = candidate;
    }

    this.isUnderLengthRetry = attempt.isUnderLength;
    this.textToFix = canFixByParagraph(attempt.violations) ? attempt.text : undefined;
    this.textToFill =
      !this.hasAskedToFill && canFillByParagraph(attempt.violations) ? attempt.text : undefined;
    this.hasAskedToFill ||= this.textToFill !== undefined;
    this.reasons = [
      ...attempt.violations.map((violation) => violation.detail),
      ...(attempt.thinSpots === undefined ? [] : [attempt.thinSpots]),
    ];
  }

  public toBestOutcome(): CheckedSectionText {
    return {
      text: this.best.text,
      violations: this.best.violations,
      ...(this.best.keptAttempt === undefined ? {} : { keptAttempt: this.best.keptAttempt }),
    };
  }
}

const retryReasonSeparator: string = ' / ';
const sectionSeparator: string = '\n\n';
const fillReasonLabel: string = '모자란 분량만 채움: ';

function describeAttemptForTrace(
  request: SectionExpansionRequest,
  attemptNumber: number,
  retry: SectionRetryHint,
): TraceCallTag {
  return {
    expansionSectionIndex: request.sectionNumber,
    ...(request.beatNumbers.length === 0 ? {} : { beatIds: request.beatNumbers.map(String) }),
    attempt: attemptNumber,
    ...(retry.retryReasons.length === 0
      ? {}
      : { retryReason: retry.retryReasons.join(retryReasonSeparator) }),
  };
}

export class ExpandSectionStage implements ISceneStage {
  public readonly id: SceneStageId = 'expandSection';

  public async run(run: SceneGenerationRun, stageWarnings: SceneWarning[]): Promise<void> {
    const plan: SectionExpansionPlan = this.planSectionExpansion(run);
    const finished: FinishedSections = this.reuseFinishedSections(run, plan.sections.length);
    const work: SectionExpansionWork = {
      run,
      plan,
      finished,
      expandedLengths: new Map<number, number>(),
    };

    try {
      await runCallsTogether(
        plan.threads,
        run.callLimits.stage,
        async (thread) => await this.expandThread(work, thread),
      );
    } finally {
      this.reportMeasuredSections(work);
    }

    stageWarnings.push(...finished.list().flatMap((section) => section.warnings));
    run.draftBody = finished
      .list()
      .map((section) => section.text)
      .join(sectionSeparator);
    const catchphraseOveruse: readonly string[] = findCatchphraseOveruse({
      text: run.draftBody,
      characters: run.context.characters,
      beatCount: run.context.scene.card?.beats?.length ?? 0,
      tuning: run.tuning,
    });
    stageWarnings.push(
      ...catchphraseOveruse.map((message): SceneWarning => ({ message, kinds: ['catchphrase'] })),
    );
  }

  private reuseFinishedSections(run: SceneGenerationRun, sectionCount: number): FinishedSections {
    const resumed: SceneExpansionProgress | undefined = run.checkpoints.takeResumedExpansion();
    resumed?.sections.forEach((section, index) => {
      if (section !== null) {
        run.report({ kind: 'section-reused', expansionSectionIndex: index + 1 });
      }
    });

    return new FinishedSections(sectionCount, resumed);
  }

  private async expandThread(
    work: SectionExpansionWork,
    thread: readonly number[],
  ): Promise<void> {
    const { run, plan, finished }: SectionExpansionWork = work;

    for (const index of thread) {
      if (finished.has(index)) {
        continue;
      }

      const neighbours: SectionNeighbours = await this.waitForNeighbours(work, thread, index);
      if (finished.hasStopped()) {
        return;
      }

      run.onProgress?.('expandSection', finished.countNextStarted(), plan.sections.length);
      try {
        await this.finishSection(work, index, neighbours);
      } catch (error) {
        finished.stopAt(index);
        await run.checkpoints.recordExpansion(run, finished.toProgress());
        throw error;
      }
    }
  }

  private async waitForNeighbours(
    { plan, finished }: SectionExpansionWork,
    thread: readonly number[],
    index: number,
  ): Promise<SectionNeighbours> {
    const isThreadStart: boolean = index === thread[0];
    const isBeforeNextThread: boolean =
      index === thread.at(-1) && index + 1 < plan.sections.length;

    return {
      previousSection: isThreadStart ? undefined : finished.getText(index - 1),
      isPreviousSectionUnseen: isThreadStart && index > 0,
      nextSection: isBeforeNextThread ? await finished.waitForText(index + 1) : undefined,
    };
  }

  private async finishSection(
    work: SectionExpansionWork,
    index: number,
    neighbours: SectionNeighbours,
  ): Promise<void> {
    const { run, plan, finished }: SectionExpansionWork = work;
    const repaired: CheckedSectionText = await this.expandAndRepairSection(work, index, neighbours);

    finished.record(index, {
      text: repaired.text,
      warnings: this.listSectionWarnings(run, plan, index, repaired),
    });
    await run.checkpoints.recordExpansion(run, finished.toProgress());
    assertNotCancelled(run.shouldCancel);
  }

  private reportMeasuredSections(work: SectionExpansionWork): void {
    const { run, plan, finished, expandedLengths }: SectionExpansionWork = work;
    let startOffset: number | undefined = 0;

    for (const [index, section] of plan.sections.entries()) {
      const text: string | undefined = finished.getText(index);
      const expandedLength: number | undefined = expandedLengths.get(index);
      const beatNumbers: readonly number[] = plan.beatNumbersBySection[index] ?? [];

      if (text !== undefined && expandedLength !== undefined) {
        run.report({
          kind: 'section-measured',
          expansionSectionIndex: index + 1,
          ...(beatNumbers.length === 0 ? {} : { beatNumbers }),
          ...(startOffset === undefined ? {} : { startOffset }),
          lengths: {
            target: plan.targetLengths[index] as number,
            skeleton: section.length,
            expanded: expandedLength,
            final: text.length,
          },
        });
      }
      startOffset =
        text === undefined || startOffset === undefined
          ? undefined
          : startOffset + text.length + sectionSeparator.length;
    }
  }

  private planSectionExpansion(run: SceneGenerationRun): SectionExpansionPlan {
    const outputLimit: number = run.input.sectionOutputLimit ?? SECTION_OUTPUT_LIMIT;
    const sections: string[] = splitSkeletonIntoSections(
      run.polishedText,
      planSectionCount(run.styleDirective?.targetWordCount ?? 0, outputLimit),
    );
    const targetLengths: number[] = sectionTargetLengths(run.styleDirective, sections, outputLimit);
    const beats: SceneBeat[] = run.context.scene.card?.beats ?? [];
    const coordinatesBySection: string[][] = sectionSceneCoordinates(
      run.sceneCoordinates,
      sections,
      beats,
      run.wording,
    );
    const placesBySection: string[][] = sectionPlaces(run.sceneCoordinates, sections, beats);
    const passageNumbersBySection: number[][] = sectionPassageNumbers(sections);
    const beatNumbersBySection: readonly (readonly number[])[] = findSectionOwnBeats(run, sections);
    const scenePlaces: string[] = beats.flatMap((beat) =>
      typeof beat === 'string' || beat.place === undefined ? [] : [beat.place],
    );
    const backgroundFacts: string[] = backgroundFactLines(run.background);
    const castFactsBySection: string[][] = beatNumbersBySection.map((beatNumbers) =>
      selectSectionCastFacts({ characters: run.context.characters, beats, beatNumbers }),
    );
    const catchphraseBudgetsBySection: CatchphraseBudget[][] = planSectionCatchphraseBudgets({
      characters: run.context.characters,
      sceneLimit: beats.length * run.tuning.catchphrasePerBeatLimit,
      sectionTargetLengths: targetLengths,
    });
    const craftContract: CraftContract = resolveCraftContract(run.styleDirective?.craftContract);
    const sentenceFrameBudgetsBySection: (SentenceFrameBudget | undefined)[] =
      planSectionSentenceFrameBudgets({
        frames: craftContract.sentenceFrames,
        framesPer10kChars: craftContract.sentenceFramesPer10kChars,
        sectionTargetLengths: targetLengths,
      });
    const withheldAddressTermsBySection: string[][] = planSectionWithheldAddressTerms({
      skeleton: run.polishedText,
      sections,
      terms: findBeatCoinedAddressTerms(beats, run.context.characters),
    });

    return {
      sections,
      threads: planSectionThreads(
        sections,
        findSmallerCallLimit(run.callLimits, [run.providers.sceneSectionExpansion]),
      ),
      targetLengths,
      coordinatesBySection,
      placesBySection,
      passageNumbersBySection,
      beatNumbersBySection,
      scenePlaces,
      backgroundFacts,
      castFactsBySection,
      catchphraseBudgetsBySection,
      sentenceFrameBudgetsBySection,
      withheldAddressTermsBySection,
    };
  }

  private async expandAndRepairSection(
    { run, plan, expandedLengths }: SectionExpansionWork,
    index: number,
    neighbours: SectionNeighbours,
  ): Promise<CheckedSectionText> {
    const section: string = plan.sections[index] as string;
    const outcome: CheckedSectionText = await this.expandSectionWithRetries(
      run,
      this.buildSectionRequest(plan, index, neighbours),
      withAttribution(
        {
          ...buildGenerateOptions(run.providers, 'sceneSectionExpansion'),
          styleDirective: run.styleDirective,
        },
        { primary: run.sceneRef },
      ),
    );

    const trimmed: CheckedSectionText = trimRunAhead(run.polishedText, section, outcome, run.tuning);
    const restored: CheckedSectionText = restoreSectionBreaks(section, trimmed);
    this.reportSectionRepair(run, index + 1, { outcome, trimmed, restored });
    expandedLengths.set(index, outcome.text.length);

    return restored;
  }

  private reportSectionRepair(
    run: SceneGenerationRun,
    sectionNumber: number,
    texts: {
      readonly outcome: CheckedSectionText;
      readonly trimmed: CheckedSectionText;
      readonly restored: CheckedSectionText;
    },
  ): void {
    const { outcome, trimmed, restored } = texts;

    if (outcome.violations.length > 0) {
      run.report({
        kind: 'output-kept-despite-violations',
        expansionSectionIndex: sectionNumber,
        ...(outcome.keptAttempt === undefined ? {} : { attempt: outcome.keptAttempt }),
        reasons: outcome.violations.map((violation) => violation.detail),
        afterText: outcome.text,
      });
    }
    if (trimmed.text !== outcome.text) {
      run.report({
        kind: 'text-trimmed',
        expansionSectionIndex: sectionNumber,
        rule: 'runs-ahead',
        beforeText: outcome.text,
        afterText: trimmed.text,
      });
    }
    if (restored.text !== trimmed.text) {
      run.report({
        kind: 'scene-breaks-restored',
        expansionSectionIndex: sectionNumber,
        rule: 'scene-breaks',
        beforeText: trimmed.text,
        afterText: restored.text,
      });
    }
  }

  private buildSectionRequest(
    plan: SectionExpansionPlan,
    index: number,
    neighbours: SectionNeighbours,
  ): SectionExpansionRequest {
    return {
      ...neighbours,
      sectionNumber: index + 1,
      beatNumbers: plan.beatNumbersBySection[index] ?? [],
      section: plan.sections[index] as string,
      upcomingOpening:
        neighbours.nextSection === undefined
          ? extractSectionOpening(plan.sections[index + 1])
          : undefined,
      targetLength: plan.targetLengths[index] as number,
      backgroundFacts: scopeBackgroundFacts(
        plan.backgroundFacts,
        plan.placesBySection[index] ?? [],
        plan.scenePlaces,
      ),
      castFacts: plan.castFactsBySection[index] ?? [],
      sceneCoordinates: plan.coordinatesBySection[index] ?? [],
      sectionPlaces: plan.placesBySection[index] ?? [],
      catchphraseBudgets: plan.catchphraseBudgetsBySection[index] ?? [],
      sentenceFrameBudget: plan.sentenceFrameBudgetsBySection[index],
      withheldAddressTerms: plan.withheldAddressTermsBySection[index] ?? [],
    };
  }

  private listSectionWarnings(
    run: SceneGenerationRun,
    plan: SectionExpansionPlan,
    index: number,
    repaired: CheckedSectionText,
  ): SceneWarning[] {
    const sectionNumber: number = index + 1;
    const beatNumbers: readonly number[] = plan.beatNumbersBySection[index] ?? [];
    const passageNumbers: readonly number[] = plan.passageNumbersBySection[index] ?? [];
    const label: string = describeExpansionSection(sectionNumber, beatNumbers);
    const location: Pick<SceneWarning, 'sectionNumber' | 'sectionUnit' | 'passageNumbers' | 'beatNumbers'> = {
      sectionNumber,
      sectionUnit: 'expansion',
      ...(passageNumbers.length === 0 ? {} : { passageNumbers }),
      ...(beatNumbers.length === 0 ? {} : { beatNumbers }),
    };
    const violationWarnings: SceneWarning[] = repaired.violations.map((violation) => ({
      message: `${label}: ${violation.detail}`,
      kinds: [violation.kind],
      ...location,
    }));
    const recaps: number = countRecapPhrases(repaired.text);
    if (recaps <= run.tuning.sectionRecapPhraseLimit) {
      return violationWarnings;
    }

    return [
      ...violationWarnings,
      {
        message: `${label}: 앞 장면을 «아까 …»로 되짚는 표현이 ${recaps}회입니다 (허용 ${run.tuning.sectionRecapPhraseLimit}회). 새 반응·논평·대사로 채우는 쪽이 낫습니다`,
        ...location,
      },
    ];
  }

  private async expandSectionWithRetries(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    options: GenerateTextOptions,
  ): Promise<CheckedSectionText> {
    const attempts: SectionExpansionAttempts = new SectionExpansionAttempts(
      request.section,
      request.targetLength,
      run.tuning.sectionLengthDistanceWeight,
    );

    for (let attempt: number = 0; attempt <= run.tuning.sectionRetryLimit; attempt += 1) {
      const retry: SectionRetryHint = attempts.describeRetry();
      const attemptOptions: GenerateTextOptions = {
        ...options,
        traceTag: describeAttemptForTrace(request, attempt + 1, retry),
      };
      const expanded: string =
        (await this.requestSectionFill(run, request, attemptOptions, retry)) ??
        (await this.requestParagraphFixes(run, request, attemptOptions, retry)) ??
        (await this.requestSectionExpansion(run, request, attemptOptions, retry));
      const violations: SectionViolation[] = this.validateSection(run, request, expanded);

      if (violations.length === 0) {
        return { text: expanded, violations: [] };
      }

      run.report({
        kind: 'output-rejected',
        expansionSectionIndex: request.sectionNumber,
        attempt: attempt + 1,
        reasons: violations.map((violation) => violation.detail),
        afterText: expanded,
      });

      const isUnderLength: boolean = violations.some((violation) => violation.kind === 'too-short');
      attempts.recordRejected({
        attemptNumber: attempt + 1,
        text: expanded,
        violations,
        weight: weighViolations(violations, run.tuning.violationWeights),
        hasSevereViolation: violations.some(
          (violation) =>
            run.tuning.violationWeights[violation.kind] >= run.tuning.sectionSevereViolationWeight,
        ),
        isUnderLength,
        thinSpots: isUnderLength ? this.describeThinSpots(run, request, expanded) : undefined,
      });
    }

    return attempts.toBestOutcome();
  }

  private async requestSectionFill(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    options: GenerateTextOptions,
    { textToFill, retryReasons }: SectionRetryHint,
  ): Promise<string | undefined> {
    if (textToFill === undefined) {
      return undefined;
    }

    const fillOptions: GenerateTextOptions = {
      ...options,
      traceTag: {
        ...options.traceTag,
        retryReason: `${fillReasonLabel}${retryReasons.join(retryReasonSeparator)}`,
      },
    };
    const filled: string | undefined = await rewriteParagraphs(
      textToFill,
      async (numbered) =>
        await run.aiService.fillSceneSection(
          {
            ...this.describeSectionFix(run, request, { text: textToFill, reasons: retryReasons }),
            ...numbered,
            missingLength: request.targetLength - textToFill.length,
          },
          fillOptions,
        ),
      insertParagraphs,
    );
    if (filled === undefined || filled === textToFill) {
      return undefined;
    }

    return this.closeWithSceneBreak(run, request, curlDialogueQuotes(filled));
  }

  private async requestParagraphFixes(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    options: GenerateTextOptions,
    { textToFix, retryReasons }: SectionRetryHint,
  ): Promise<string | undefined> {
    if (textToFix === undefined) {
      return undefined;
    }

    const fixed: string | undefined = await rewriteParagraphs(
      textToFix,
      async (numbered) =>
        await run.aiService.fixSceneSectionParagraphs(
          {
            ...numbered,
            ...this.describeSectionFix(run, request, { text: textToFix, reasons: retryReasons }),
          },
          options,
        ),
    );
    if (fixed === undefined || fixed === textToFix) {
      return undefined;
    }

    return this.closeWithSceneBreak(run, request, curlDialogueQuotes(fixed));
  }

  private describeSectionFix(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    rejected: { readonly text: string; readonly reasons: readonly string[] },
  ): SectionFixContext {
    return {
      ...this.describeSectionRules(run, request),
      reasons: rejected.reasons,
      ...extractSectionSeams(
        [request.previousSection ?? '', rejected.text, request.nextSection ?? ''],
        1,
        run.tuning.seamWindowChars,
      ),
    };
  }

  private describeSectionRules(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
  ): SectionRules {
    return {
      section: request.section,
      backgroundFacts: request.backgroundFacts,
      castFacts: request.castFacts,
      skeletonFacts: run.skeletonFacts,
      sceneCoordinates: request.sceneCoordinates,
      catchphraseLimits: request.catchphraseBudgets.map(describeCatchphraseBudget),
      ...(request.sentenceFrameBudget === undefined
        ? {}
        : { sentenceFrameLimit: describeSentenceFrameBudget(request.sentenceFrameBudget) }),
      withheldAddressTerms: request.withheldAddressTerms,
    };
  }

  private async requestSectionExpansion(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    options: GenerateTextOptions,
    retry: SectionRetryHint,
  ): Promise<string> {
    const expanded: string = await run.aiService.expandSceneSection(
      {
        ...this.describeSectionRules(run, request),
        skeleton: run.polishedText,
        previousSection: request.previousSection,
        isPreviousSectionUnseen: request.isPreviousSectionUnseen,
        upcomingOpening: request.upcomingOpening,
        finishedNextOpening: extractSectionOpening(request.nextSection),
        targetLength: request.targetLength,
        ...this.describeNarrationShare(run),
        backgroundConflicts: run.backgroundFactConflicts.map(formatBackgroundFactConflict),
        ...(run.wording.asides.length === 0 ? {} : { asides: run.wording.asides }),
        retryReasons: retry.retryReasons,
        isUnderLengthRetry: retry.isUnderLengthRetry,
      },
      options,
    );

    return this.closeWithSceneBreak(run, request, curlDialogueQuotes(expanded));
  }

  private describeNarrationShare(run: SceneGenerationRun): SectionNarrationShare {
    const purpose: string | undefined = run.context.scene.card?.purpose;

    return {
      ...(purpose === undefined ? {} : { purpose }),
      isLeanNarration: run.isLeanNarration,
    };
  }

  private closeWithSceneBreak(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    expanded: string,
  ): string {
    const closed: string = restoreClosingSceneBreak(request.section, expanded);
    if (closed !== expanded) {
      run.report({
        kind: 'scene-breaks-restored',
        expansionSectionIndex: request.sectionNumber,
        rule: 'scene-breaks',
        beforeText: expanded,
        afterText: closed,
      });
    }

    return closed;
  }

  private validateSection(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    expanded: string,
  ): SectionViolation[] {
    return validateExpandedSection({
      skeleton: run.polishedText,
      section: request.section,
      expanded,
      characters: run.context.characters,
      targetLength: request.targetLength,
      canStayShort: run.isLeanNarration,
      ...(request.previousSection === undefined
        ? {}
        : { previousSection: request.previousSection }),
      ...(request.nextSection === undefined ? {} : { nextSection: request.nextSection }),
      sectionPlaces: request.sectionPlaces,
      backgroundFacts: request.backgroundFacts,
      catchphraseBudgets: request.catchphraseBudgets,
      ...(request.sentenceFrameBudget === undefined
        ? {}
        : { sentenceFrameBudget: request.sentenceFrameBudget }),
      withheldAddressTerms: request.withheldAddressTerms,
      beatTimes: listBeatTimes(run.context.scene.card?.beats),
      tuning: run.tuning,
    });
  }

  private describeThinSpots(
    run: SceneGenerationRun,
    request: SectionExpansionRequest,
    expanded: string,
  ): string | undefined {
    return describeThinExpansionSpots(
      findThinExpansionSpots(request.section, expanded, run.tuning.dialogueMinimumQuotedLength),
    );
  }
}
