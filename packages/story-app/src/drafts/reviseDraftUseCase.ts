import type { AiGateway } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';
import {
  type ChapterNarrationDefaults,
  findBeatCoinedAddressTerms,
  type IProjectRepository,
  type ISceneCacheRepository,
  type ISceneRepository,
  sceneCacheFilePath,
  type SceneCacheKey,
  type SceneCacheRecord,
} from '@storyboard/story-model';
import {
  type UsageAttribution,
  buildStyleDirective,
  type DraftGenerationStepId,
  type TraceRunStatus,
  draftGenerationTraceKind,
  draftRevisionTraceKind,
} from '@storyboard/story-contracts';
import { chronologyCheckLines, chronologyPromptLines, type ChronologyTelling } from '@storyboard/story-chronology';
import {
  type StoryUri,
  type NarrationDirective,
  type StoryboardProject,
  type SceneFile,
  type SceneContext,
  type NarrativeContext,
  type StoryState,
  type Draft,
  type ProjectSetting,
  sceneBeatText,
  createDraft,
  formatBibleFactLines,
  formatCharacterProfileLines,
  storyStateFactLines,
  parseDraft,
  serializeDraft,
  readDraftFile,
  writeDraftFile,
  resolveSceneTargetLength,
  type SceneBeat,
  extractErrorMessage,
} from '@storyboard/story-format';
import {
  sceneContextPaths,
  type StoryboardProjectPaths,
  computeDraftBodyHash,
  scenePath,
} from '@storyboard/story-model';
import type { GenerationTraceRecorder, TraceRunSession } from '@storyboard/story-ai';
import { describeNarratorPhraseOveruse, describeReviseRound, describeStatedCountMismatch, type DraftCandidateRejectionReason, findNarratorPhraseOveruse, findStatedCountMismatches, type DraftHistoryArchiver, listSceneCoordinates, type ResolvedSceneGenerationTuning, resolveSceneGenerationTuning, ReviseLoop, type ReviseLoopContext, type ReviseLoopFailure, type ReviseLoopResult, type ReviseRound, type ReviseSeedIssues, type RevisionPlanRecorder, sceneCoordinatesFromBeats, type SceneNarrationResolver, type SceneThreadContext, wordBeatsForPrompt, type PromptBeatWording } from '@storyboard/story-drafts';
import {
  FinalBeatCoverageTracer,
  type FinalBeatCoverageRequest,
} from '#app/drafts/finalBeatCoverageTracer';
import type { IFileSystem } from '@storyboard/story-host';
import type { SceneContextReader } from '#app/memory/sceneContextReader';
import { focalOf, tellingOf, type SceneChronologyTeller } from '#app/chronology/sceneChronologyTeller';
import type { StoryLedger } from '@storyboard/story-memory';
import { formatAugmentCards, type StoryboardAiService } from '@storyboard/story-ai';
import type { AiProviderRegistry } from '@storyboard/story-ai';
import type { ConfigBridge, TaskAiConfigResolved } from '@storyboard/story-settings';

async function readProjectIfPresent(
  projectRepository: IProjectRepository,
  projectJsonUri: StoryUri,
): Promise<StoryboardProject | undefined> {
  try {
    return await projectRepository.read(projectJsonUri);
  } catch {
    return undefined;
  }
}

interface ReviseNarration {
  readonly threadPaths: StoryboardProjectPaths;
  readonly previousSceneOrder: number | undefined;
  readonly narration: NarrationDirective | undefined;
}

async function resolveReviseNarration(
  resolver: SceneNarrationResolver,
  paths: StoryboardProjectPaths,
  scene: SceneFile,
  project: StoryboardProject | undefined,
): Promise<ReviseNarration> {
  if (project === undefined) {
    return {
      threadPaths: paths,
      previousSceneOrder: undefined,
      narration: undefined,
    };
  }

  const chapterDefaults: ChapterNarrationDefaults = await resolver.readChapterDefaults(
    paths,
    scene.order,
  );
  const thread: SceneThreadContext = await resolver.resolveThread(
    paths,
    scene,
    project,
    chapterDefaults.thread,
  );
  const narration: NarrationDirective | undefined = await resolver.resolveNarration(
    paths,
    scene,
    project,
    chapterDefaults,
  );

  return {
    threadPaths: thread.threadPaths,
    previousSceneOrder: thread.previousSceneOrder,
    narration,
  };
}

export interface ReviseDraftRequest {
  readonly workspaceUri: StoryUri;
  readonly paths: StoryboardProjectPaths;
  readonly draftUri: StoryUri;
  readonly sceneStem: string;
  readonly maxIterations: number;
  readonly maxCompressionPercent: number;
  readonly reviseScoreThreshold: number;
  readonly onProgress?: (message: string) => void;
  readonly onChecksSent?: () => void;
  readonly shouldCancel?: () => boolean;
  readonly seedIssues?: ReviseSeedIssues;
  readonly followsGeneration?: boolean;
}

export interface ReviseDraftWorkflowResult {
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

export type ReviseOutcomeStatus =
  | 'passed'
  | 'applied'
  | 'unresolved'
  | 'rejected'
  | 'timeout'
  | 'failed'
  | 'cancelled';

export interface ReviseOutcome {
  readonly status: ReviseOutcomeStatus;
  readonly revisionCount: number;
  readonly warning?: string;
}

export function describeReviseOutcome(reviseResult: ReviseDraftWorkflowResult): ReviseOutcome {
  const { revisionCount } = reviseResult;
  const kept: string =
    revisionCount > 0 ? `재작성 ${revisionCount}회는 반영했습니다` : '초안은 생성된 그대로입니다';

  if (reviseResult.failure) {
    const stage: '검사' | '재작성' = reviseResult.failure.stage === 'check' ? '검사' : '재작성';
    return {
      status: reviseResult.failure.kind === 'timeout' ? 'timeout' : 'failed',
      revisionCount,
      warning: `검수 ${stage}${stage === '검사' ? '가' : '이'} 끝나지 않아 감수를 멈췄습니다. ${kept}: ${reviseResult.failure.message}`,
    };
  }

  if (reviseResult.rejection) {
    return {
      status: 'rejected',
      revisionCount,
      warning:
        `검수 재작성 결과가 안전 기준(${reviseResult.rejection.reason})을 통과하지 않아 원본을 유지했습니다 ` +
        `(${reviseResult.rejection.candidateLength}자 / 원본 ${reviseResult.rejection.originalLength}자).`,
    };
  }

  if (reviseResult.cancelled) {
    return { status: 'cancelled', revisionCount };
  }

  if (reviseResult.passed) {
    return { status: revisionCount > 0 ? 'applied' : 'passed', revisionCount };
  }

  return {
    status: revisionCount > 0 ? 'applied' : 'unresolved',
    revisionCount,
    warning: describeUnresolvedFindings(reviseResult, kept),
  };
}

function describeUnresolvedFindings(reviseResult: ReviseDraftWorkflowResult, kept: string): string {
  const findingLines: string = reviseResult.instructions
    .map((instruction) => `\n- ${instruction}`)
    .join('');

  return (
    `검수 지적 ${reviseResult.instructions.length}건(막는 지적 ${reviseResult.remainingBlocking}건)을 ` +
    `재작성 한도 안에 풀지 못했습니다. ${kept}.${findingLines}`
  );
}

interface ReviseDraftWorkflowOutcome {
  readonly result: ReviseDraftWorkflowResult;
  readonly finishedText?: FinalBeatCoverageRequest;
}

interface ReviseDraftContext {
  readonly beats: readonly string[];
  readonly loop: ReviseLoopContext;
  readonly draft: ReturnType<typeof parseDraft>;
}

async function loadSceneCoordinateLines(
  fs: IFileSystem,
  repository: ISceneCacheRepository | undefined,
  paths: StoryboardProjectPaths,
  scene: {
    readonly sceneId?: string;
    readonly stem: string;
    readonly card?: { readonly beats?: readonly SceneBeat[] };
  },
  characters: readonly { readonly id: string; readonly name: string }[],
  jumpMinutes: number,
): Promise<string[]> {
  const recorded: readonly string[] | undefined = (
    await readRecordedSceneCache(fs, repository, paths, scene)
  )?.sceneCoordinates;

  const nameById: Map<string, string> = new Map(
    characters.map((character) => [character.id, character.name]),
  );
  const beats: readonly SceneBeat[] = scene.card?.beats ?? [];
  const wording: PromptBeatWording = wordBeatsForPrompt(beats, (ref) => nameById.get(ref) ?? ref, jumpMinutes);
  const coordinates: readonly string[] =
    recorded ?? listSceneCoordinates(sceneCoordinatesFromBeats(beats, wording));

  return [...coordinates.map((line) => `장면 좌표 ${line}`), ...wording.offscreen.listForCheck()];
}

async function readRecordedSceneCache(
  fs: IFileSystem,
  repository: ISceneCacheRepository | undefined,
  paths: StoryboardProjectPaths,
  scene: { readonly sceneId?: string; readonly stem: string },
): Promise<SceneCacheRecord | undefined> {
  if (!repository) {
    return undefined;
  }

  const cacheUri: StoryUri = sceneCacheFilePath(paths, scene);
  try {
    return (await fs.exists(cacheUri)) ? await repository.read(cacheUri) : undefined;
  } catch {
    return undefined;
  }
}

const skeletonFactLabel: string = '이 장면에서 정한 사실';

async function loadSkeletonFactLines(
  fs: IFileSystem,
  repository: ISceneCacheRepository | undefined,
  paths: StoryboardProjectPaths,
  scene: { readonly sceneId?: string; readonly stem: string },
): Promise<string[]> {
  const recorded: SceneCacheRecord | undefined = await readRecordedSceneCache(fs, repository, paths, scene);
  return (recorded?.skeletonFacts ?? []).map((fact) => `${skeletonFactLabel} — ${fact}`);
}

interface ReviseContextOptions {
  readonly jumpMinutes: number;
  readonly chronologyTeller: Pick<SceneChronologyTeller, 'tell'>;
}

const chronologyFactLabel: string = '씬 사이';

interface ReviseSceneSources {
  readonly scene: SceneFile;
  readonly context: SceneContext;
  readonly setting: ProjectSetting | undefined;
  readonly reviseNarration: ReviseNarration;
}

async function prepareReviseDraftContext(
  fs: IFileSystem,
  projectRepository: IProjectRepository,
  scenes: ISceneRepository,
  sceneContext: SceneContextReader,
  storyLedger: StoryLedger,
  narrationResolver: SceneNarrationResolver,
  paths: StoryboardProjectPaths,
  draftUri: StoryUri,
  sceneStem: string,
  sceneCacheRepository: ISceneCacheRepository | undefined,
  options: ReviseContextOptions,
): Promise<ReviseDraftContext> {
  const sources: ReviseSceneSources = await loadReviseSceneSources(
    projectRepository,
    scenes,
    sceneContext,
    narrationResolver,
    paths,
    sceneStem,
  );
  const factLines: string[] = await loadReviseFactLines(
    fs,
    sceneContext,
    storyLedger,
    paths,
    sources,
    sceneCacheRepository,
    options.jumpMinutes,
  );
  const chronology: ChronologyTelling | undefined = tellingOf(
    await options.chronologyTeller.tell(paths.workspaceRoot, sceneStem, focalOf(sources.reviseNarration.narration)),
  );

  const draft: Draft = parseDraft(await readDraftFile(draftUri, fs));
  const loop: ReviseLoopContext = buildReviseLoopContext(
    draft,
    [...factLines, ...chronologyPromptLines(chronology).map((line) => `${chronologyFactLabel} — ${line}`)],
    sources,
    chronologyCheckLines(chronology),
  );

  return { draft, beats: loop.beats, loop };
}

async function loadReviseSceneSources(
  projectRepository: IProjectRepository,
  scenes: ISceneRepository,
  sceneContext: SceneContextReader,
  narrationResolver: SceneNarrationResolver,
  paths: StoryboardProjectPaths,
  sceneStem: string,
): Promise<ReviseSceneSources> {
  const scene: SceneFile = await scenes.readByUri(scenePath(paths.workspaceRoot, sceneStem));
  const context: SceneContext = await sceneContext.build(sceneContextPaths(paths), scene);
  const project: StoryboardProject | undefined = await readProjectIfPresent(
    projectRepository,
    paths.projectJson,
  );
  const reviseNarration: ReviseNarration = await resolveReviseNarration(
    narrationResolver,
    paths,
    scene,
    project,
  );

  return { scene, context, setting: project?.setting, reviseNarration };
}

async function loadReviseFactLines(
  fs: IFileSystem,
  sceneContext: SceneContextReader,
  storyLedger: StoryLedger,
  paths: StoryboardProjectPaths,
  sources: ReviseSceneSources,
  sceneCacheRepository: ISceneCacheRepository | undefined,
  jumpMinutes: number,
): Promise<string[]> {
  const { scene, context } = sources;
  const { threadPaths, previousSceneOrder, narration } = sources.reviseNarration;
  const narrative: NarrativeContext = await sceneContext.buildNarrative(
    sceneContextPaths(threadPaths),
    context,
    {
      ...(previousSceneOrder === undefined ? {} : { previousSceneOrder }),
      ...(narration?.knowledge === 'witnessed' && narration.focal
        ? { focalFilter: { focal: narration.focal } }
        : {}),
    },
  );
  const canonFactLines: string[] = formatBibleFactLines(context, narrative.bibleFacts);
  const priorState: StoryState = await storyLedger.read(
    threadPaths.workspaceRoot,
    threadPaths.threadId,
  );

  return [
    ...canonFactLines,
    ...storyStateFactLines(priorState, scene.order, scene.body),
    ...(await loadSceneCoordinateLines(
      fs,
      sceneCacheRepository,
      paths,
      scene,
      context.characters,
      jumpMinutes,
    )),
    ...(await loadSkeletonFactLines(fs, sceneCacheRepository, paths, scene)),
  ];
}

function buildReviseLoopContext(
  draft: Draft,
  factLines: string[],
  sources: ReviseSceneSources,
  secretLines: readonly string[],
): ReviseLoopContext {
  const { scene, context, setting } = sources;

  return {
    format: draft.format,
    intent: scene.body,
    beats: (scene.card?.beats ?? []).map(sceneBeatText),
    factLines,
    ...(secretLines.length === 0 ? {} : { secretLines }),
    castProfileLines: context.characters.flatMap(formatCharacterProfileLines),
    characterNames: context.characters.map((character) => character.name),
    characterCards: formatAugmentCards(context.characters, undefined),
    styleConstraints: setting?.styleConstraints ?? [],
    qualityCriteria: setting?.qualityCriteria ?? [],
    styleDirective: buildStyleDirective(
      setting,
      scene.frontmatter.targetWordCount,
      scene.body,
      sources.reviseNarration.narration,
    ),
    characters: context.characters,
    targetLength: resolveSceneTargetLength(scene.frontmatter.targetWordCount, scene.body),
    coinedAddressTerms: findBeatCoinedAddressTerms(scene.card?.beats ?? [], context.characters),
  };
}

export interface ReviseDraftUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly configBridge: ConfigBridge;
  readonly generator: string;
  readonly project: IProjectRepository;
  readonly scenes: ISceneRepository;
  readonly sceneContext: SceneContextReader;
  readonly storyLedger: StoryLedger;
  readonly sceneNarration: SceneNarrationResolver;
  readonly aiGateway: AiGateway;
  readonly providerRegistry: AiProviderRegistry;
  readonly traceRecorder: GenerationTraceRecorder;
  readonly sceneCache: ISceneCacheRepository;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
  readonly chronologyTeller: Pick<SceneChronologyTeller, 'tell'>;
}

export class ReviseDraftUseCase {
  public constructor(private readonly dependencies: ReviseDraftUseCaseDependencies) {}

  public async execute(request: ReviseDraftRequest): Promise<ReviseDraftWorkflowResult> {
    const { traceRecorder } = this.dependencies;
    const session: TraceRunSession = await traceRecorder.startRun(request.workspaceUri, {
      kind: draftRevisionTraceKind,
      subject: { sceneStem: request.sceneStem },
      ...(request.followsGeneration === true ? { continuesRunOfKind: draftGenerationTraceKind } : {}),
    });
    const reviseStep: DraftGenerationStepId = 'reviseLoop';

    try {
      const outcome: ReviseDraftWorkflowOutcome = await traceRecorder.runStage(
        request.workspaceUri,
        reviseStep,
        () => this.runReviseDraftWorkflow(request),
        (revised) => revised.result.failure?.message,
      );
      const { result } = outcome;
      if (outcome.finishedText !== undefined) {
        await new FinalBeatCoverageTracer(this.dependencies).trace(outcome.finishedText);
      }
      const status: TraceRunStatus = result.cancelled
        ? 'cancelled'
        : result.failure === undefined
          ? 'completed'
          : 'failed';
      await session.finish(status, result.failure?.message);
      return result;
    } catch (error) {
      await session.finish('failed', extractErrorMessage(error));
      throw error;
    }
  }

  private async runReviseDraftWorkflow(
    request: ReviseDraftRequest,
  ): Promise<ReviseDraftWorkflowOutcome> {
    const { paths, draftUri, sceneStem } = request;
    const { fileSystem, project, scenes, sceneContext, storyLedger, sceneNarration } = this.dependencies;
    const { aiGateway, traceRecorder, sceneCache } = this.dependencies;

    const aiService: StoryboardAiService = aiGateway.createService(request.workspaceUri);
    const reviseContext: ReviseDraftContext = await prepareReviseDraftContext(
      fileSystem,
      project,
      scenes,
      sceneContext,
      storyLedger,
      sceneNarration,
      paths,
      draftUri,
      sceneStem,
      sceneCache,
      {
        jumpMinutes: this.resolveTuning().sceneBreakTimeJumpMinutes,
        chronologyTeller: this.dependencies.chronologyTeller,
      },
    );

    const loopResult: ReviseLoopResult = await this.runReviseLoop(
      request,
      aiService,
      reviseContext,
    );

    await this.recordRevisionRounds(paths, sceneStem, loopResult.rounds);
    if (!loopResult.cancelled) {
      this.warnLeftoverBodyFlaws(sceneStem, reviseContext, loopResult.body);
    }
    void traceRecorder.recordEvent(request.workspaceUri, {
      kind: 'text-measured',
      lengths: { before: reviseContext.draft.body.length, after: loopResult.body.length },
    });

    if (loopResult.revisionCount > 0 && !loopResult.rejection && !loopResult.cancelled) {
      await this.writeRevisedDraft(request, reviseContext, loopResult.body);
    }

    const hasFinishedText: boolean = !loopResult.cancelled && loopResult.failure === undefined;
    return {
      result: this.toWorkflowResult(loopResult),
      ...(hasFinishedText
        ? {
            finishedText: {
              workspaceRoot: request.workspaceUri,
              sceneStem,
              beats: reviseContext.beats,
              body: loopResult.body,
              aiService,
            },
          }
        : {}),
    };
  }

  private async runReviseLoop(
    request: ReviseDraftRequest,
    aiService: StoryboardAiService,
    reviseContext: ReviseDraftContext,
  ): Promise<ReviseLoopResult> {
    const { sceneStem, maxIterations, reviseScoreThreshold, maxCompressionPercent } = request;
    const { logger, providerRegistry, traceRecorder } = this.dependencies;
    const attribution: UsageAttribution = { primary: { kind: 'scene', id: sceneStem } };
    const tuning: ResolvedSceneGenerationTuning = this.resolveTuning();

    return await new ReviseLoop({
      aiService,
      registry: providerRegistry,
      attribution,
      loopContext: reviseContext.loop,
      body: reviseContext.draft.body,
      maxIterations,
      reviseScoreThreshold,
      maxCompressionPercent,
      sectionMaxChars: tuning.reviseSectionMaxChars,
      narratorPhraseSceneLimit: tuning.narratorPhraseSceneLimit,
      callLimits: this.dependencies.configBridge.getCallLimits(),
      onProgress: request.onProgress,
      onChecksSent: request.onChecksSent,
      shouldCancel: request.shouldCancel,
      ...(request.seedIssues === undefined ? {} : { seedIssues: request.seedIssues }),
      onRound: (round): void => {
        logger.info(`${sceneStem}: ${describeReviseRound(round)}`);
        void traceRecorder.recordEvent(request.workspaceUri, {
          kind: 'revision-checked',
          attempt: round.round,
          message: describeReviseRound(round),
          reasons: round.instructions,
        });
      },
      onSectionJudged: (judgement): void => {
        void traceRecorder.recordEvent(request.workspaceUri, {
          kind: judgement.rejectionReason === undefined ? 'revision-accepted' : 'revision-rejected',
          revisionSectionIndex: judgement.section + 1,
          attempt: judgement.round,
          ...(judgement.rejectionReason === undefined ? {} : { rule: judgement.rejectionReason }),
          beforeText: judgement.originalText,
          afterText: judgement.candidateText,
        });
      },
    }).run();
  }

  private resolveTuning(): ResolvedSceneGenerationTuning {
    return resolveSceneGenerationTuning(this.dependencies.configBridge.getSceneGenerationTuning());
  }

  private warnNarratorPhraseOveruse(
    sceneStem: string,
    reviseContext: ReviseDraftContext,
    body: string,
  ): void {
    const overuse: string[] = findNarratorPhraseOveruse({
      body,
      voice: reviseContext.loop.styleDirective?.narration?.voice ?? [],
      limit: this.resolveTuning().narratorPhraseSceneLimit,
    }).map(describeNarratorPhraseOveruse);
    for (const line of overuse) {
      this.dependencies.logger.warn(`${sceneStem}: ${line}`);
    }
  }

  private warnLeftoverBodyFlaws(
    sceneStem: string,
    reviseContext: ReviseDraftContext,
    body: string,
  ): void {
    this.warnNarratorPhraseOveruse(sceneStem, reviseContext, body);
    this.warnStatedCountMismatches(sceneStem, body);
  }

  private warnStatedCountMismatches(sceneStem: string, body: string): void {
    const mismatches: string[] = findStatedCountMismatches(body).map(describeStatedCountMismatch);
    for (const line of mismatches) {
      this.dependencies.logger.warn(`${sceneStem}: ${line}`);
    }
  }

  private async findSceneCacheKey(
    paths: StoryboardProjectPaths,
    sceneStem: string,
  ): Promise<SceneCacheKey> {
    const sceneId: string | undefined = (
      await this.dependencies.scenes.find(paths.workspaceRoot, sceneStem)
    )?.content.header.id;
    return sceneId === undefined ? { stem: sceneStem } : { stem: sceneStem, sceneId };
  }

  private async recordRevisionRounds(
    paths: StoryboardProjectPaths,
    sceneStem: string,
    rounds: readonly ReviseRound[],
  ): Promise<void> {
    try {
      await this.dependencies.revisionPlanRecorder.recordRounds(
        paths,
        await this.findSceneCacheKey(paths, sceneStem),
        rounds,
      );
    } catch (error) {
      this.dependencies.logger.warn(`감수 회차 기록을 남기지 못했습니다: ${String(error)}`);
    }
  }

  private async writeRevisedDraft(
    request: ReviseDraftRequest,
    reviseContext: ReviseDraftContext,
    revisedBody: string,
  ): Promise<void> {
    const { paths, draftUri, sceneStem } = request;
    const { fileSystem, generator, providerRegistry } = this.dependencies;
    const revisionConfig: TaskAiConfigResolved = providerRegistry.getTaskAiConfig('draftRevision');
    const revised: Draft = createDraft({
      sceneStem,
      format: reviseContext.draft.format,
      body: revisedBody,
      warnings: reviseContext.draft.warnings,
      generator,
      providerId: revisionConfig.providerId,
      model: revisionConfig.model,
    });

    await this.archiveCurrentDraft(paths, sceneStem, draftUri);
    await writeDraftFile(draftUri, fileSystem, revised);
    await this.refreshSceneCacheBodyHash(paths, sceneStem, revised);
  }

  private async archiveCurrentDraft(
    paths: StoryboardProjectPaths,
    sceneStem: string,
    draftUri: StoryUri,
  ): Promise<void> {
    try {
      await this.dependencies.draftHistoryArchiver.archive(paths.workspaceRoot, sceneStem, draftUri);
    } catch (error) {
      this.dependencies.logger.warn(`이전 초안을 판본으로 보관하지 못했습니다: ${String(error)}`);
    }
  }

  private toWorkflowResult(loopResult: ReviseLoopResult): ReviseDraftWorkflowResult {
    return {
      passed: loopResult.passed,
      revisionCount: loopResult.revisionCount,
      remainingBlocking: loopResult.remainingBlocking,
      cancelled: loopResult.cancelled,
      instructions: loopResult.instructions,
      preservedOriginal: loopResult.preservedOriginal,
      rejection: loopResult.rejection,
      ...(loopResult.failure === undefined ? {} : { failure: loopResult.failure }),
      rounds: loopResult.rounds,
    };
  }

  private async refreshSceneCacheBodyHash(
    paths: StoryboardProjectPaths,
    sceneStem: string,
    revised: ReturnType<typeof createDraft>,
  ): Promise<void> {
    const repository: ISceneCacheRepository | undefined = this.dependencies.sceneCache;

    if (!repository) {
      return;
    }

    const cacheUri: StoryUri = sceneCacheFilePath(paths, await this.findSceneCacheKey(paths, sceneStem));

    try {
      const record: SceneCacheRecord = await repository.read(cacheUri);
      await repository.write(cacheUri, {
        ...record,
        bodyHash: computeDraftBodyHash(parseDraft(serializeDraft(revised)).body),
      });
    } catch (error) {
      this.dependencies.logger.warn(`씬 캐시의 본문 해시를 갱신하지 못했습니다: ${String(error)}`);
    }
  }
}
