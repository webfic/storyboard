import { selectSectionCastFacts } from '#drafts/pipeline/sectionCastFacts';
import { splitDraftParagraphs } from '#drafts/pipeline/beatLocations';
import { curlDialogueQuotes } from '#drafts/pipeline/dialogueQuotes';
import { leanNarrationSkeletonRatio } from '#drafts/pipeline/leanNarration';
import { characterSpeechToOthers } from '#drafts/pipeline/scene/characterVoices';
import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import { SkeletonCallAhead } from '#drafts/pipeline/scene/skeletonCallAhead';
import {
  beatText,
  buildSkeletonContext,
  listBeatTimes,
  missingBeatsViolation,
  reversedBeatsViolation,
  skeletonTargetLength,
  skeletonWarningLabel,
  thinDialogueReasons,
  validatePlannedSceneBreaks,
  weighViolations,
} from '#drafts/pipeline/scene/skeletonChecks';
import {
  applyPlannedSceneBreaks,
  ensureLeadingMarker,
  keepOnlyMarkers,
  planSkeletonCalls,
  renderPlannedNarrative,
  type PlannedBreakResult,
  type SceneBreakPlan,
  type SkeletonCall,
} from '#drafts/pipeline/sceneBreakPlan';
import {
  countMissingSceneCoordinates,
  extractSceneCoordinates,
  hasSceneCoordinates,
  sceneCoordinatesFromBeats,
  type ExtractedSceneCoordinates,
} from '#drafts/pipeline/sceneCoordinates';
import {
  assertNotCancelled,
  buildGenerateOptions,
  withAttribution,
} from '#drafts/pipeline/sceneGenerationStages';
import type { SceneGenerationPipelineAiService } from '#drafts/pipeline/sceneGenerationTypes';
import {
  findClockSentenceViolations,
  findSeamRepeatViolations,
  findSkeletonCatchphraseOverruns,
  validateSceneSkeleton,
  type SectionViolation,
} from '#drafts/pipeline/sectionValidation';
import { characterCatchphrases, type GenerateTextOptions } from '@storyboard/story-ai';
import {
  type CatchphraseBudget,
  type CoinedAddress,
  findBeatCoinedAddresses,
  findWithheldAddressTermsUsed,
  listAddressTermsCoinedAfter,
  planCatchphraseBudgets,
  type SceneWarning,
  withholdCatchphrases,
} from '@storyboard/story-model';
import {
  formatBackgroundFactConflict,
  type CoverageStatus,
  type SceneCoverageIssue,
  type TraceBeatStatus,
  type TraceCallTag,
} from '@storyboard/story-contracts';
import type {
  SceneBeat,
} from '@storyboard/story-format';

export interface CombinedSkeletonDraft {
  readonly text: string;
  readonly warnings: readonly SceneWarning[];
}

export type SkeletonCallInput = Parameters<
  SceneGenerationPipelineAiService['draftSceneSkeleton']
>[0];

export interface SkeletonDraft {
  readonly text: string;
  readonly violations: readonly SectionViolation[];
  readonly missingBeats: readonly string[];
  readonly retries: number;
}

export interface SkeletonCallBatch {
  readonly base: SkeletonCallInput;
  readonly options: GenerateTextOptions;
  readonly calls: readonly SkeletonCall[];
  readonly plan: SceneBreakPlan;
  readonly targetLength: number;
}

interface SkeletonCallRequest {
  readonly input: SkeletonCallInput;
  readonly options: GenerateTextOptions;
  readonly coverageBeats: readonly string[];
  readonly segmentNumbers?: readonly number[];
  readonly partTag?: TraceCallTag;
}

interface NextSkeletonCall {
  readonly ahead: SkeletonCallAhead;
  readonly requestAfter: (text: string) => SkeletonCallRequest | undefined;
}

interface BestSkeletonAttempt {
  readonly text: string;
  readonly violations: readonly SectionViolation[];
  readonly missingBeats: readonly string[];
  readonly weight: number;
  readonly distance: number;
}

interface CheckedSkeleton {
  readonly text: string;
  readonly violations: readonly SectionViolation[];
  readonly missingBeats: readonly string[];
}

interface SkeletonCoverageGaps {
  readonly missingBeats: readonly string[];
  readonly reversedBeats: readonly string[];
}

function keepSegmentMarkers(
  response: string,
  segmentNumbers: readonly number[] | undefined,
): string {
  if (segmentNumbers === undefined) {
    return response;
  }

  const firstSegment: number | undefined = segmentNumbers[0];
  const withLeadingMarker: string =
    firstSegment === undefined ? response : ensureLeadingMarker(response, firstSegment);
  return keepOnlyMarkers(withLeadingMarker, segmentNumbers);
}

function earlyAddressViolation(earlyTerms: readonly string[]): SectionViolation[] {
  if (earlyTerms.length === 0) {
    return [];
  }

  return [
    {
      kind: 'address',
      detail: `뒤 사건에서 처음 붙는 호칭을 앞당겨 썼습니다 (${earlyTerms.map((term) => `«${term}»`).join(', ')}). 이번 사건들에서는 이름이나 다른 말로 부르세요`,
    },
  ];
}

class SkeletonRetryTally {
  private reasons: string[] = [];
  private best: BestSkeletonAttempt | undefined;
  private retries: number = 0;

  public startAttempt(attempt: number): void {
    this.retries = attempt;
  }

  public addRetryReasons(input: SkeletonCallInput): SkeletonCallInput {
    return { ...input, ...(this.reasons.length > 0 ? { retryReasons: this.reasons } : {}) };
  }

  public recordRejected(candidate: BestSkeletonAttempt, reasons: string[]): void {
    const { best } = this;
    if (
      best === undefined ||
      candidate.weight < best.weight ||
      (candidate.weight === best.weight && candidate.distance < best.distance)
    ) {
      this.best = candidate;
    }

    this.reasons = reasons;
  }

  public toAcceptedDraft(text: string): SkeletonDraft {
    return { text, violations: [], missingBeats: [], retries: this.retries };
  }

  public toBestDraft(): SkeletonDraft {
    return {
      text: this.best?.text ?? '',
      violations: this.best?.violations ?? [],
      missingBeats: this.best?.missingBeats ?? [],
      retries: this.retries,
    };
  }
}

export class SkeletonDrafter {
  private readonly beats: readonly SceneBeat[];

  private readonly coinedAddresses: readonly CoinedAddress[];

  public constructor(private readonly run: SceneGenerationRun) {
    this.beats = run.context.scene.card?.beats ?? [];
    this.coinedAddresses = findBeatCoinedAddresses(this.beats, run.context.characters);
  }

  public async draft(stageWarnings: SceneWarning[]): Promise<void> {
    const { run } = this;
    const targetLength: number | undefined = skeletonTargetLength(
      run.styleDirective,
      run.isLeanNarration
        ? Math.max(run.tuning.skeletonRatio, leanNarrationSkeletonRatio)
        : run.tuning.skeletonRatio,
    );
    const base: SkeletonCallInput = {
      narrativeSource:
        run.breakPlan === undefined || !run.wording.offscreen.hasOffscreen
          ? run.narrativeSource
          : renderPlannedNarrative(this.beats, run.breakPlan, run.wording, undefined, run.wording.offscreenAt),
      ...(run.design.length > 0 ? { design: run.design } : {}),
      personas: run.personasUsed,
      catchphrases: characterCatchphrases(run.context.characters),
      characterKnowledge: run.input.characterKnowledge,
      speechToOthers: characterSpeechToOthers(run.context.characters),
      castFacts: this.selectCastFacts(),
      background: run.background,
      backgroundConflicts: run.backgroundFactConflicts.map(formatBackgroundFactConflict),
      previousContext: buildSkeletonContext(run.condensedPreviousContext, run.input),
      grounding: run.context.scene.frontmatter.grounding,
      ...(targetLength === undefined ? {} : { targetLength }),
      ...(run.breakPlan === undefined ? {} : { plannedBreaks: true }),
      ...(run.wording.asides.length === 0 ? {} : { asides: run.wording.asides }),
      ...(run.wording.offscreen.hasOffscreen && run.breakPlan !== undefined ? { hasOffscreen: true } : {}),
    };
    const options: GenerateTextOptions = withAttribution(
      {
        ...buildGenerateOptions(run.providers, 'sceneSkeleton'),
        styleDirective: run.styleDirective,
      },
      { primary: run.sceneRef },
    );
    const calls: SkeletonCall[] | undefined =
      run.breakPlan === undefined
        ? undefined
        : planSkeletonCalls(run.breakPlan, targetLength, run.tuning.skeletonCharsPerCall);

    const skeleton: CombinedSkeletonDraft =
      calls === undefined || calls.length === 1 || targetLength === undefined
        ? await this.draftInOneCall(base, options)
        : await this.draftInCalls({
            base,
            options,
            calls,
            plan: run.breakPlan as SceneBreakPlan,
            targetLength,
          });
    stageWarnings.push(...skeleton.warnings);
    this.adopt(skeleton.text, stageWarnings);
  }

  public async recordSkeletonFacts(): Promise<void> {
    this.run.skeletonFacts = await this.extractSkeletonFacts();
  }

  private selectCastFacts(): string[] {
    return selectSectionCastFacts({
      characters: this.run.context.characters,
      beats: this.beats,
      beatNumbers: this.beats.map((_, beatIndex) => beatIndex + 1),
    });
  }

  private async extractSkeletonFacts(): Promise<string[]> {
    const { run } = this;
    if (run.skeleton.trim().length === 0) {
      return [];
    }

    return await run.aiService.extractSkeletonFacts(
      { skeleton: run.skeleton, narrativeSource: run.narrativeSource, castFacts: this.selectCastFacts() },
      withAttribution(buildGenerateOptions(run.providers, 'skeletonFacts'), {
        primary: run.sceneRef,
      }),
    );
  }

  private async draftInOneCall(
    base: SkeletonCallInput,
    options: GenerateTextOptions,
  ): Promise<CombinedSkeletonDraft> {
    const { run, beats } = this;
    const endState: string | undefined = run.context.scene.card?.endState;
    const everyBeat: number[] = beats.map((_, beatIndex) => beatIndex);

    run.onProgress?.('draftSkeleton', 1, 1);
    const whole: SkeletonDraft = await this.draftWithRetries({
      input: {
        ...this.withCallLimits(base, everyBeat),
        ...(endState === undefined ? {} : { endState }),
      },
      options,
      coverageBeats: beats.map((beat) => beatText(beat) ?? ''),
    });
    run.skeletonCallParagraphs = [
      {
        beatNumbers: everyBeat.map((beatIndex) => beatIndex + 1),
        paragraphCount: splitDraftParagraphs(whole.text).length,
      },
    ];

    return {
      text: whole.text,
      warnings: whole.violations.map((violation) => ({
        message: `${skeletonWarningLabel('뼈대', whole.retries)}: ${violation.detail}`,
        kinds: [violation.kind],
      })),
    };
  }

  private async draftInCalls(batch: SkeletonCallBatch): Promise<CombinedSkeletonDraft> {
    const { run, beats } = this;
    const { options, calls } = batch;
    const drafts: SkeletonDraft[] = await this.draftEachCall(batch);
    const parts: string[] = drafts.map((draft) => draft.text);
    const text: string = parts.join('\n\n');
    const reported: string[] = drafts.flatMap((draft) => draft.missingBeats);
    const stillMissing: Set<string> = new Set(
      reported.length === 0 ? [] : await this.findMissingBeats(reported, text, options),
    );
    if (reported.length > 0) {
      run.report({
        kind: 'beats-checked',
        beats: reported.flatMap((reportedText) => {
          const beatIndex: number = beats.findIndex((beat) => beatText(beat) === reportedText);
          const status: TraceBeatStatus = stillMissing.has(reportedText) ? 'missing' : 'present';
          return beatIndex === -1 ? [] : [{ number: beatIndex + 1, text: reportedText, status }];
        }),
      });
    }
    run.skeletonCallParagraphs = calls.map((call, index) => ({
      beatNumbers: call.beats.map((beat) => beat + 1),
      paragraphCount: splitDraftParagraphs(parts[index] ?? '').length,
    }));
    return { text, warnings: this.describeCallWarnings(drafts, stillMissing) };
  }

  private async draftEachCall(batch: SkeletonCallBatch): Promise<SkeletonDraft[]> {
    const { run } = this;
    const ahead: SkeletonCallAhead = new SkeletonCallAhead();
    const parts: string[] = [];
    const drafts: SkeletonDraft[] = [];

    try {
      for (const [index, call] of batch.calls.entries()) {
        run.onProgress?.('draftSkeleton', index + 1, batch.calls.length);
        const next: SkeletonCall | undefined = batch.calls[index + 1];

        const skeletonDraft: SkeletonDraft = await this.draftWithRetries(
          this.buildCallRequest(batch, call, parts),
          {
            ahead,
            requestAfter: (text) =>
              next === undefined ? undefined : this.buildCallRequest(batch, next, [...parts, text]),
          },
        );
        parts.push(skeletonDraft.text);
        drafts.push(skeletonDraft);
        assertNotCancelled(run.shouldCancel);
      }
    } finally {
      ahead.drop('뼈대 쓰기가 멈춰 미리 보낸 호출을 버렸습니다');
    }

    return drafts;
  }

  private buildCallRequest(
    batch: SkeletonCallBatch,
    call: SkeletonCall,
    priorParts: readonly string[],
  ): SkeletonCallRequest {
    const { run, beats } = this;
    const { base, options, calls, plan, targetLength } = batch;
    const totalBeats: number = calls.reduce((sum, { beats: callBeats }) => sum + callBeats.length, 0);
    const endState: string | undefined = run.context.scene.card?.endState;
    const callIndex: number = calls.indexOf(call);
    const next: SkeletonCall | undefined = calls[callIndex + 1];
    const nextBeat: string | undefined =
      next === undefined ? undefined : beatText(beats[next.beats[0] ?? -1]);

    return {
      input: {
        ...this.withCallLimits(base, call.beats),
        narrativeSource: renderPlannedNarrative(beats, plan, run.wording, call.beats, run.wording.offscreenAt),
        targetLength: Math.round((targetLength * call.beats.length) / totalBeats),
        ...(priorParts.length > 0 ? { priorSkeleton: priorParts.join('\n\n') } : {}),
        ...(nextBeat === undefined ? {} : { nextBeat }),
        ...(next === undefined && endState !== undefined ? { endState } : {}),
      },
      options,
      coverageBeats: call.beats.map((beat) => beatText(beats[beat]) ?? ''),
      segmentNumbers: call.markers,
      partTag: {
        skeletonCallIndex: callIndex + 1,
        beatIds: call.beats.map((beat) => String(beat + 1)),
      },
    };
  }

  private describeCallWarnings(
    drafts: readonly SkeletonDraft[],
    stillMissing: ReadonlySet<string>,
  ): SceneWarning[] {
    return drafts.flatMap((draft, index) => {
      const sectionNumber: number = index + 1;
      const label: string = skeletonWarningLabel(
        `뼈대 ${sectionNumber}/${drafts.length}`,
        draft.retries,
      );
      const kept: SectionViolation[] = [
        ...draft.violations.filter((violation) => violation.kind !== 'missing-beats'),
        ...missingBeatsViolation(draft.missingBeats.filter((beat) => stillMissing.has(beat))),
      ];
      return kept.map((violation) => ({
        message: `${label}: ${violation.detail}`,
        kinds: [violation.kind],
        sectionNumber,
        sectionUnit: 'skeleton',
      }));
    });
  }

  private async draftWithRetries(
    request: SkeletonCallRequest,
    nextCall?: NextSkeletonCall,
  ): Promise<SkeletonDraft> {
    const tally: SkeletonRetryTally = new SkeletonRetryTally();
    const { skeletonRetryLimit } = this.run.tuning;

    for (let attempt: number = 0; attempt <= skeletonRetryLimit; attempt += 1) {
      tally.startAttempt(attempt);
      const attemptRequest: SkeletonCallRequest = this.tagAttempt(
        { ...request, input: tally.addRetryReasons(request.input) },
        attempt + 1,
      );
      const answerSentAhead: Promise<string> | undefined =
        attempt === 0 ? nextCall?.ahead.takeAnswerTo(request.input.priorSkeleton) : undefined;
      const checked: CheckedSkeleton = await this.checkSkeleton(
        await (answerSentAhead ?? this.sendCall(attemptRequest)),
        attemptRequest,
        nextCall,
      );

      if (checked.violations.length === 0) {
        return tally.toAcceptedDraft(checked.text);
      }

      const reasons: string[] = this.buildRetryReasons(checked);
      tally.recordRejected(this.rankSkeleton(checked, request.input.targetLength), reasons);
      if (attempt < skeletonRetryLimit) {
        nextCall?.ahead.drop(`앞 조각을 다시 쓰게 되어 미리 보낸 호출을 버렸습니다: ${reasons.join(' / ')}`);
      }
    }

    return tally.toBestDraft();
  }

  private tagAttempt(request: SkeletonCallRequest, attempt: number): SkeletonCallRequest {
    const retryReasons: readonly string[] = request.input.retryReasons ?? [];

    return {
      ...request,
      options: {
        ...request.options,
        traceTag: {
          ...request.partTag,
          attempt,
          ...(retryReasons.length === 0 ? {} : { retryReason: retryReasons.join(' / ') }),
        },
      },
    };
  }

  private async sendCall(request: SkeletonCallRequest, signal?: AbortSignal): Promise<string> {
    return await this.run.aiService.draftSceneSkeleton(request.input, {
      ...request.options,
      ...(signal === undefined ? {} : { signal }),
    });
  }

  private sendNextCallAhead(text: string, nextCall: NextSkeletonCall | undefined): void {
    const nextRequest: SkeletonCallRequest | undefined = nextCall?.requestAfter(text);
    const priorSkeleton: string | undefined = nextRequest?.input.priorSkeleton;
    if (nextRequest === undefined || priorSkeleton === undefined) {
      return;
    }

    assertNotCancelled(this.run.shouldCancel);
    nextCall?.ahead.send(priorSkeleton, (signal) =>
      this.sendCall(this.tagAttempt(nextRequest, 1), signal),
    );
  }

  private async checkSkeleton(
    rawResponse: string,
    request: SkeletonCallRequest,
    nextCall: NextSkeletonCall | undefined,
  ): Promise<CheckedSkeleton> {
    const { options, coverageBeats, segmentNumbers } = request;
    const skeleton: string = keepSegmentMarkers(curlDialogueQuotes(rawResponse), segmentNumbers);
    const structureViolations: SectionViolation[] = this.findStructureViolations(skeleton, request);
    const wordingViolations: SectionViolation[] = this.findWordingViolations(skeleton, request.input);
    const passesChecksWithoutModel: boolean =
      structureViolations.length === 0 && wordingViolations.length === 0;
    if (passesChecksWithoutModel) {
      this.sendNextCallAhead(skeleton, nextCall);
    }

    const { missingBeats, reversedBeats }: SkeletonCoverageGaps = await this.findCoverageGaps(
      coverageBeats,
      skeleton,
      options,
    );
    this.reportCheckedBeats(coverageBeats, { missingBeats, reversedBeats }, options.traceTag ?? {});

    return {
      text: skeleton,
      violations: [
        ...structureViolations,
        ...missingBeatsViolation(missingBeats),
        ...reversedBeatsViolation(reversedBeats),
        ...wordingViolations,
      ],
      missingBeats,
    };
  }

  private findStructureViolations(
    skeleton: string,
    { input, segmentNumbers }: SkeletonCallRequest,
  ): SectionViolation[] {
    const { tuning, breakPlan, context } = this.run;

    return [
      ...validateSceneSkeleton(skeleton, input.targetLength, tuning),
      ...findSeamRepeatViolations({
        previousText: input.priorSkeleton,
        text: skeleton,
        characters: context.characters,
        tuning,
      }),
      ...validatePlannedSceneBreaks(skeleton, breakPlan, segmentNumbers),
    ];
  }

  private findWordingViolations(skeleton: string, input: SkeletonCallInput): SectionViolation[] {
    return [
      ...earlyAddressViolation(
        findWithheldAddressTermsUsed(skeleton, input.withheldAddressTerms ?? []),
      ),
      ...findSkeletonCatchphraseOverruns(skeleton, input.catchphraseBudgets ?? []),
      ...findClockSentenceViolations({
        text: skeleton,
        beatTimes: listBeatTimes(this.beats),
        tuning: this.run.tuning,
      }),
    ];
  }

  private withCallLimits(input: SkeletonCallInput, callBeats: readonly number[]): SkeletonCallInput {
    const withAddresses: SkeletonCallInput = this.withAddressCoinage(input, callBeats);
    const budgets: CatchphraseBudget[] = this.planCallCatchphraseBudgets(
      callBeats,
      withAddresses.withheldAddressTerms ?? [],
    );

    return budgets.length === 0 ? withAddresses : { ...withAddresses, catchphraseBudgets: budgets };
  }

  private planCallCatchphraseBudgets(
    callBeats: readonly number[],
    withheldTerms: readonly string[],
  ): CatchphraseBudget[] {
    const limit: number = callBeats.length * this.run.tuning.catchphrasePerBeatLimit;

    return planCatchphraseBudgets(this.run.context.characters, limit).flatMap(
      (budget): CatchphraseBudget[] => {
        const phrases: string[] = budget.phrases.filter(
          (phrase) => !withheldTerms.includes(phrase.trim()),
        );
        return phrases.length === 0 || limit <= 0 ? [] : [{ ...budget, phrases }];
      },
    );
  }

  private withAddressCoinage(
    input: SkeletonCallInput,
    callBeats: readonly number[],
  ): SkeletonCallInput {
    const lastBeat: number = Math.max(...callBeats);
    const withheldTerms: string[] = listAddressTermsCoinedAfter(this.coinedAddresses, lastBeat);
    const coinedNotes: string[] = this.coinedAddresses
      .filter((entry) => callBeats.includes(entry.beatIndex))
      .map(
        (entry) =>
          `«${entry.term}»: «${beatText(this.beats[entry.beatIndex]) ?? ''}»에서 처음 붙는다`,
      );

    return {
      ...input,
      ...(withheldTerms.length === 0
        ? {}
        : {
            withheldAddressTerms: withheldTerms,
            catchphrases: withholdCatchphrases(input.catchphrases ?? new Map(), withheldTerms),
          }),
      ...(coinedNotes.length === 0 ? {} : { coinedAddressNotes: coinedNotes }),
    };
  }

  private reportCheckedBeats(
    beats: readonly string[],
    coverage: SkeletonCoverageGaps,
    tag: TraceCallTag,
  ): void {
    if (beats.length === 0) {
      return;
    }

    const statusOf = (text: string): TraceBeatStatus =>
      coverage.missingBeats.includes(text)
        ? 'missing'
        : coverage.reversedBeats.includes(text)
          ? 'reversed'
          : 'present';
    this.run.report({
      kind: 'beats-checked',
      ...(tag.skeletonCallIndex === undefined ? {} : { skeletonCallIndex: tag.skeletonCallIndex }),
      ...(tag.attempt === undefined ? {} : { attempt: tag.attempt }),
      beats: beats.map((text, index) => ({
        number: Number(tag.beatIds?.[index] ?? index + 1),
        text,
        status: statusOf(text),
      })),
    });
  }

  private rankSkeleton(
    checked: CheckedSkeleton,
    targetLength: number | undefined,
  ): BestSkeletonAttempt {
    const weight: number = weighViolations(checked.violations, this.run.tuning.violationWeights);
    const distance: number =
      targetLength === undefined ? 0 : Math.abs(checked.text.length - targetLength);

    return { ...checked, weight, distance };
  }

  private buildRetryReasons(checked: CheckedSkeleton): string[] {
    const { tuning, breakPlan } = this.run;

    return [
      ...checked.violations.map((violation) => violation.detail),
      ...thinDialogueReasons(checked.text, checked.violations, breakPlan, this.beats, tuning),
    ];
  }

  private async findMissingBeats(
    beats: readonly string[],
    skeleton: string,
    options: GenerateTextOptions,
  ): Promise<string[]> {
    const coverage: SkeletonCoverageGaps = await this.findCoverageGaps(beats, skeleton, options);
    return [...coverage.missingBeats];
  }

  private async findCoverageGaps(
    beats: readonly string[],
    skeleton: string,
    options: GenerateTextOptions,
  ): Promise<SkeletonCoverageGaps> {
    if (beats.length === 0) {
      return { missingBeats: [], reversedBeats: [] };
    }

    const issues: SceneCoverageIssue[] = await this.run.aiService.checkSceneCoverage(
      beats,
      skeleton,
      options,
    );
    const beatsWithStatus = (status: CoverageStatus): string[] =>
      issues
        .filter((issue) => issue.status === status)
        .map((issue) => beats[issue.index - 1])
        .filter((beat): beat is string => beat !== undefined);

    return { missingBeats: beatsWithStatus('missing'), reversedBeats: beatsWithStatus('reversed') };
  }

  public adopt(skeletonText: string, stageWarnings: SceneWarning[]): void {
    const { run } = this;
    const applied: PlannedBreakResult | undefined =
      run.breakPlan === undefined
        ? undefined
        : applyPlannedSceneBreaks(skeletonText, run.breakPlan);
    if (applied !== undefined && !applied.hasNoMarkers) {
      run.skeleton = applied.text;
      run.sceneCoordinates = {
        segments: applied.coordinates,
        isAlignedWithBreaks: true,
        beats: applied.beats,
      };
      run.polishedText = run.skeleton;
      return;
    }

    const extracted: ExtractedSceneCoordinates = extractSceneCoordinates(skeletonText);
    run.skeleton = extracted.text;
    const missingCoordinates: number = countMissingSceneCoordinates(extracted.ledger);
    if (hasSceneCoordinates(extracted.ledger) && missingCoordinates === 0) {
      run.sceneCoordinates = extracted.ledger;
    } else {
      run.sceneCoordinates = sceneCoordinatesFromBeats(run.context.scene.card?.beats, run.wording);
      if (hasSceneCoordinates(extracted.ledger)) {
        stageWarnings.push({
          message: `뼈대: 장면 표식이 ${missingCoordinates}곳 빠져 비트의 좌표를 대신 씁니다.`,
        });
      }
    }
    run.polishedText = run.skeleton;
  }
}
