import type { BatchSceneList, BeatRange, ISceneBatchRepository, SceneGenerationPipelineStage } from '@storyboard/story-drafts';
import type {
  GenerateDraftRequest,
  GenerateDraftResult,
  GenerateDraftUseCase,
} from '#app/drafts/generateDraftUseCase';
import type { ReviseAfterGenerateGate } from '#app/drafts/reviseAfterGenerateGate';
import {
  describeReviseOutcome,
  type ReviseDraftWorkflowResult,
} from '#app/drafts/reviseDraftUseCase';
import { addBeatSpansToWarnings, type DraftWarning, draftWarningMessages, type IUseCase } from '@storyboard/story-model';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type {
  BeatLocation,
  DraftGenerationStepId,
} from '@storyboard/story-contracts';
import {
  STORYBOARD_FILE_EXTENSIONS,
  type StoryUri,
} from '@storyboard/story-format';
import type { SceneRunReport, SceneRunReporter } from '#app/drafts/sceneRunReport';
import { summarizeUsageByStage, type StageUsage } from '@storyboard/story-ai';
import type { UsageMeter, UsageMeterSession } from '@storyboard/story-ai';

export type GenerateAllDraftsProgress = {
  readonly current: number;
  readonly kind: 'pipeline' | 'prepared' | 'revising' | 'saving';
  readonly label: string;
  readonly stage?: SceneGenerationPipelineStage;
  readonly stageCurrent?: number;
  readonly stageTotal?: number;
  readonly total: number;
};

export interface DraftBatchSceneResult {
  readonly stem: string;
  readonly ok: boolean;
  readonly cached: boolean;
  readonly usage: readonly StageUsage[];
  readonly warnings: readonly DraftWarning[];
  readonly message?: string;
  readonly seedHonoured?: boolean;
  readonly beatRanges?: readonly BeatRange[];
  readonly beatLocations?: readonly BeatLocation[];
  readonly traceRunId?: string;
}

export type GenerateAllDraftsSummary = {
  readonly cacheHits: number;
  readonly failureLabels: readonly string[];
  readonly failures: number;
  readonly generated: number;
  readonly sceneCount: number;
  readonly pausedWithRemaining?: number;
  readonly heldMessage?: string;
  readonly usage: readonly StageUsage[];
  readonly scenes: readonly DraftBatchSceneResult[];
};

export type GenerateAllDraftsResult =
  | { readonly kind: 'no_projects'; readonly ok: false }
  | { readonly kind: 'no_scenes'; readonly ok: false }
  | { readonly kind: 'completed'; readonly ok: true; readonly summary: GenerateAllDraftsSummary };

export type GenerateAllDraftsOptions = {
  readonly force?: boolean;
  readonly allowUnconfirmed?: boolean;
  readonly onProgress?: (progress: GenerateAllDraftsProgress) => void;
  readonly shouldCancel?: () => boolean;
  readonly shouldPause?: () => boolean;
};

interface BatchSceneRun {
  readonly draft: GenerateDraftResult;
  readonly reviseWarning?: string;
}

const reviseStage: DraftGenerationStepId = 'reviseLoop';

const maxListedFailureLabels: number = 5;

interface BatchScenePosition {
  readonly current: number;
  readonly label: string;
  readonly remaining: number;
  readonly total: number;
}

type FailedDraftResult = Extract<GenerateDraftResult, { readonly ok: false }>;

function sceneStemOfBundleName(bundleName: string): string {
  const cardSuffix: string = STORYBOARD_FILE_EXTENSIONS.card;
  return bundleName.endsWith(cardSuffix) ? bundleName.slice(0, -cardSuffix.length) : bundleName;
}

function describeSceneResult(
  stem: string,
  run: BatchSceneRun,
  report: SceneRunReport,
): DraftBatchSceneResult {
  const { draft, reviseWarning } = run;
  const draftWarnings: readonly DraftWarning[] = addBeatSpansToWarnings(
    draft.ok && draft.kind === 'generated' ? draft.warnings : [],
    report.beatLocations,
  );
  const traceRunId: string | undefined =
    draft.ok && draft.kind === 'generated' ? draft.traceRunId : undefined;

  return {
    stem,
    ok: draft.ok,
    cached: draft.ok && draft.kind === 'cache_hit',
    usage: report.usage,
    warnings:
      reviseWarning === undefined
        ? draftWarnings
        : [...draftWarnings, { message: reviseWarning, stage: reviseStage }],
    ...(draft.ok ? {} : { message: draft.kind === 'failed' ? draft.message : '취소했습니다.' }),
    ...(report.seedHonoured === undefined ? {} : { seedHonoured: report.seedHonoured }),
    ...(report.beatRanges === undefined ? {} : { beatRanges: report.beatRanges }),
    ...(report.beatLocations === undefined ? {} : { beatLocations: report.beatLocations }),
    ...(traceRunId === undefined ? {} : { traceRunId }),
  };
}

function describeBatchScenePosition(
  sceneUri: StoryUri,
  index: number,
  total: number,
): BatchScenePosition {
  return {
    current: index + 1,
    label: sceneUri.path.split('/').at(-1) ?? sceneUri.fsPath,
    remaining: total - index,
    total,
  };
}

class DraftBatchTally {
  private generated: number = 0;
  private cacheHits: number = 0;
  private failures: number = 0;
  private readonly failureLabels: string[] = [];
  private pausedWithRemaining: number | undefined;
  private heldMessage: string | undefined;
  private readonly sceneResults: DraftBatchSceneResult[] = [];

  public constructor(private readonly sceneCount: number) {}

  public recordSceneResult(sceneResult: DraftBatchSceneResult): void {
    this.sceneResults.push(sceneResult);
  }

  public recordCacheHit(): void {
    this.cacheHits += 1;
  }

  public recordGenerated(): void {
    this.generated += 1;
  }

  public recordFailure(failureLabel: string): void {
    this.failures += 1;
    if (this.failureLabels.length < maxListedFailureLabels) this.failureLabels.push(failureLabel);
  }

  public recordPause(remaining: number, heldMessage?: string): void {
    this.pausedWithRemaining = remaining;
    this.heldMessage = heldMessage;
  }

  public toResult(usage: readonly StageUsage[]): GenerateAllDraftsResult {
    const pausedWithRemaining: number | undefined = this.pausedWithRemaining;

    return {
      kind: 'completed',
      ok: true,
      summary: {
        generated: this.generated,
        cacheHits: this.cacheHits,
        failures: this.failures,
        failureLabels: this.failureLabels,
        sceneCount: this.sceneCount,
        ...(pausedWithRemaining === undefined ? {} : { pausedWithRemaining }),
        ...(this.heldMessage === undefined ? {} : { heldMessage: this.heldMessage }),
        usage,
        scenes: this.sceneResults,
      },
    };
  }
}

export interface GenerateAllDraftsUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly sceneBatches: ISceneBatchRepository;
  readonly generateDraftUseCase: GenerateDraftUseCase;
  readonly reviseAfterGenerateGate: ReviseAfterGenerateGate;
  readonly sceneRunReporter: SceneRunReporter;
  readonly usageMeter: UsageMeter;
}

export class GenerateAllDraftsUseCase implements IUseCase<
  GenerateAllDraftsOptions,
  GenerateAllDraftsResult
> {
  public constructor(private readonly dependencies: GenerateAllDraftsUseCaseDependencies) {}

  public async execute(options: GenerateAllDraftsOptions = {}): Promise<GenerateAllDraftsResult> {
    const scenes: BatchSceneList = await this.dependencies.sceneBatches.listStoryboardScenes();

    if (scenes.projectCount === 0) {
      return { kind: 'no_projects', ok: false };
    }
    if (scenes.scenes.length === 0) {
      return { kind: 'no_scenes', ok: false };
    }

    const spending: UsageMeterSession = this.dependencies.usageMeter.startSession();

    try {
      const tally: DraftBatchTally = await this.generateScenes(scenes.scenes, options);
      return tally.toResult(summarizeUsageByStage(spending.records()));
    } finally {
      spending.stop();
    }
  }

  private async generateScenes(
    sceneUris: readonly StoryUri[],
    options: GenerateAllDraftsOptions,
  ): Promise<DraftBatchTally> {
    const total: number = sceneUris.length;
    const tally: DraftBatchTally = new DraftBatchTally(total);

    for (const [index, sceneUri] of sceneUris.entries()) {
      if (options.shouldCancel?.()) {
        break;
      }

      if (options.shouldPause?.()) {
        tally.recordPause(total - index);
        break;
      }

      const position: BatchScenePosition = describeBatchScenePosition(sceneUri, index, total);
      const shouldContinue: boolean = await this.generateScene(sceneUri, position, options, tally);
      if (!shouldContinue) break;
    }

    return tally;
  }

  private async generateScene(
    sceneUri: StoryUri,
    position: BatchScenePosition,
    options: GenerateAllDraftsOptions,
    tally: DraftBatchTally,
  ): Promise<boolean> {
    const { current, label, total } = position;
    options.onProgress?.({ current, kind: 'prepared', label, total });

    const { outcome, report } = await this.dependencies.sceneRunReporter.measure(
      () => this.runScene(sceneUri, position, options),
      (run) => run.draft,
    );
    return this.recordSceneRun(outcome, report, position, tally);
  }

  private async runScene(
    sceneUri: StoryUri,
    position: BatchScenePosition,
    options: GenerateAllDraftsOptions,
  ): Promise<BatchSceneRun> {
    let reviseWarning: string | undefined;
    const draft: GenerateDraftResult = await this.requestDraft(
      sceneUri,
      position,
      options,
      async (saved, onReviewChecksSent): Promise<void> => {
        reviseWarning = await this.reviseGeneratedDraft(
          sceneUri,
          saved.warnings,
          position,
          options,
          onReviewChecksSent,
        );
      },
    );

    return { draft, ...(reviseWarning === undefined ? {} : { reviseWarning }) };
  }

  private recordSceneRun(
    run: BatchSceneRun,
    report: SceneRunReport,
    position: BatchScenePosition,
    tally: DraftBatchTally,
  ): boolean {
    const { draft } = run;
    const isCancelled: boolean = !draft.ok && draft.kind === 'cancelled';

    if (!isCancelled) {
      tally.recordSceneResult(describeSceneResult(sceneStemOfBundleName(position.label), run, report));
    }

    if (!draft.ok) {
      return this.recordFailedDraft(draft, position, tally);
    }

    if (draft.kind === 'cache_hit') tally.recordCacheHit();
    else tally.recordGenerated();
    return true;
  }

  private async requestDraft(
    sceneUri: StoryUri,
    position: BatchScenePosition,
    options: GenerateAllDraftsOptions,
    onDraftSaved: GenerateDraftRequest['onDraftSaved'],
  ): Promise<GenerateDraftResult> {
    const { current, label, total } = position;

    return await this.dependencies.generateDraftUseCase.execute({
      sceneUri,
      force: options.force === true,
      suppressLoggerPanel: true,
      reviseFollows: 'when-enabled',
      ...(options.allowUnconfirmed === true ? { allowUnconfirmed: true } : {}),
      onPipelineProgress: (stage, stageCurrent, stageTotal) => {
        if (!options.shouldCancel?.()) {
          options.onProgress?.({
            current,
            kind: 'pipeline',
            label,
            stage,
            stageCurrent,
            stageTotal,
            total,
          });
        }
      },
      onSaving: () => {
        if (!options.shouldCancel?.())
          options.onProgress?.({ current, kind: 'saving', label, total });
      },
      onDraftSaved,
      shouldCancel: options.shouldCancel,
    });
  }

  private async reviseGeneratedDraft(
    sceneUri: StoryUri,
    warnings: readonly DraftWarning[],
    position: BatchScenePosition,
    options: GenerateAllDraftsOptions,
    onReviewChecksSent: () => void,
  ): Promise<string | undefined> {
    const { current, label, total } = position;
    const { logger, reviseAfterGenerateGate } = this.dependencies;
    if (warnings.length > 0) {
      logger.warn(`${label}: ${draftWarningMessages(warnings).join(' / ')}`);
    }

    const revised: ReviseDraftWorkflowResult | undefined =
      await reviseAfterGenerateGate.maybeRunAfterGenerate(sceneUri, {
        onWillRun: () => options.onProgress?.({ current, kind: 'revising', label, total }),
        onChecksSent: onReviewChecksSent,
        shouldCancel: options.shouldCancel,
      });
    const reviseWarning: string | undefined = revised && describeReviseOutcome(revised).warning;
    if (reviseWarning) {
      logger.warn(`${label}: ${reviseWarning}`);
    }
    return reviseWarning || undefined;
  }

  private recordFailedDraft(
    draftResult: FailedDraftResult,
    position: BatchScenePosition,
    tally: DraftBatchTally,
  ): boolean {
    const { label } = position;

    if (draftResult.kind === 'cancelled') return false;
    if (draftResult.reason === 'usage-limit') {
      this.dependencies.logger.warn(`${label}: ${draftResult.message}`);
      tally.recordPause(position.remaining);
      return false;
    }
    if (draftResult.reason === 'unconfirmed') {
      tally.recordPause(position.remaining, draftResult.message);
      return false;
    }

    tally.recordFailure(`${label}: ${draftResult.message}`);
    this.dependencies.logger.error(
      `Draft generation failed for ${label}`,
      new Error(draftResult.message),
    );
    return true;
  }
}
