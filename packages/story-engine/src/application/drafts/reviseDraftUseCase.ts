import type { ChapterSummaryLedger } from '#engine/persistence/cache/chapterSummaryLedger';
import { StoryLedger } from '#engine/persistence/bundles/storyLedger';
import { SceneContextReader } from '#engine/persistence/sceneContextReader';
import { ProjectRepository } from '#engine/persistence/repositories/projectRepository';
import type { AiGateway } from '#engine/application/ai/aiGateway';
import type { WorkspaceCaches } from '#engine/persistence/cache/workspaceCaches';
import type { IStoryboardLogger } from '#engine/ports/logger';
import type {
  StoryUri,
  NarrationDirective,
  StoryboardProject,
  UsageAttribution,
  SceneFile,
  SceneContext,
  NarrativeContext,
  StoryState,
  Draft,
  SceneCacheRecord,
  ProjectSetting,
} from '@storyboard/story-model';
import {
  sceneBeatText,
  sceneContextPaths,
  type StoryboardProjectPaths,
  createDraft,
  formatBibleFactLines,
  formatCharacterProfileLines,
  storyStateFactLines,
  computeDraftBodyHash,
  parseDraft,
  scenePath,
  serializeDraft,
  readDraftFile,
  writeDraftFile,
  resolveSceneTargetLength,
  buildStyleDirective,
  type SceneBeat,
  type DraftGenerationStepId,
  type TraceRunStatus,
  draftGenerationTraceKind,
  draftRevisionTraceKind,
  extractErrorMessage,
} from '@storyboard/story-model';
import type {
  GenerationTraceRecorder,
  TraceRunSession,
} from '#engine/persistence/generationTraceRecorder';
import { sceneCacheFilePath, type SceneCacheKey } from '#engine/persistence/sceneCacheWorkspace';
import { resolveSceneGenerationTuning } from '#engine/pipeline/sceneGenerationTuning';
import type { DraftHistoryArchiver } from '#engine/application/drafts/draftHistoryArchiver';
import {
  FinalBeatCoverageTracer,
  type FinalBeatCoverageRequest,
} from '#engine/application/drafts/finalBeatCoverageTracer';
import type { WorkspaceCards } from '#engine/persistence/bundles/workspaceCards';
import type { WorkspaceScenes } from '#engine/persistence/bundles/workspaceScenes';
import type { IFileSystem } from '#engine/ports/fileSystem';
import type { ISceneCacheRepository } from '#engine/application/drafts/draftRepositories';
import {
  SceneNarrationResolver,
  type ChapterNarrationDefaults,
  type SceneThreadContext,
} from '#engine/application/drafts/sceneNarrationResolver';
import { formatAugmentCards, type StoryboardAiService } from '@storyboard/story-ai';
import type {
  AiProviderRegistry,
  ConfigBridge,
  TaskAiConfigResolved,
} from '@storyboard/story-ai';
import { findBeatCoinedAddressTerms } from '#engine/pipeline/addressTerms';
import { type DraftCandidateRejectionReason } from '#engine/pipeline/draftCandidateValidation';
import { listSceneCoordinates, sceneCoordinatesFromBeats } from '#engine/pipeline/sceneCoordinates';
import type { RevisionPlanRecorder } from '#engine/persistence/revisionPlanRecorder';
import {
  ReviseLoop,
  describeReviseRound,
  type ReviseLoopContext,
  type ReviseLoopFailure,
  type ReviseLoopResult,
  type ReviseRound,
  type ReviseSeedIssues,
} from '#engine/pipeline/reviseLoop';

async function readProjectIfPresent(
  fs: IFileSystem,
  projectJsonUri: StoryUri,
): Promise<StoryboardProject | undefined> {
  try {
    return await new ProjectRepository(fs).read(projectJsonUri);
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

  return { status: revisionCount > 0 ? 'applied' : 'unresolved', revisionCount };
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
): Promise<string[]> {
  const recorded: readonly string[] | undefined = (
    await readRecordedSceneCache(fs, repository, paths, scene)
  )?.sceneCoordinates;

  const nameById: Map<string, string> = new Map(
    characters.map((character) => [character.id, character.name]),
  );
  const coordinates: readonly string[] =
    recorded ??
    listSceneCoordinates(
      sceneCoordinatesFromBeats(scene.card?.beats, (ref) => nameById.get(ref) ?? ref),
    );

  return coordinates.map((line) => `장면 좌표 ${line}`);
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

interface ReviseSceneSources {
  readonly scene: SceneFile;
  readonly context: SceneContext;
  readonly setting: ProjectSetting | undefined;
  readonly reviseNarration: ReviseNarration;
}

async function prepareReviseDraftContext(
  fs: IFileSystem,
  cards: WorkspaceCards,
  scenes: WorkspaceScenes,
  summaries: ChapterSummaryLedger,
  narrationResolver: SceneNarrationResolver,
  paths: StoryboardProjectPaths,
  draftUri: StoryUri,
  sceneStem: string,
  sceneCacheRepository: ISceneCacheRepository | undefined,
): Promise<ReviseDraftContext> {
  const sources: ReviseSceneSources = await loadReviseSceneSources(
    fs,
    cards,
    scenes,
    summaries,
    narrationResolver,
    paths,
    sceneStem,
  );
  const factLines: string[] = await loadReviseFactLines(
    fs,
    cards,
    scenes,
    summaries,
    paths,
    sources,
    sceneCacheRepository,
  );

  const draft: Draft = parseDraft(await readDraftFile(draftUri, fs));

  return {
    draft,
    beats: (sources.scene.card?.beats ?? []).map(sceneBeatText),
    loop: buildReviseLoopContext(draft, factLines, sources),
  };
}

async function loadReviseSceneSources(
  fs: IFileSystem,
  cards: WorkspaceCards,
  scenes: WorkspaceScenes,
  summaries: ChapterSummaryLedger,
  narrationResolver: SceneNarrationResolver,
  paths: StoryboardProjectPaths,
  sceneStem: string,
): Promise<ReviseSceneSources> {
  const scene: SceneFile = await scenes.readByUri(scenePath(paths.workspaceRoot, sceneStem));
  const context: SceneContext = await new SceneContextReader(fs, cards, scenes, summaries).build(
    sceneContextPaths(paths),
    scene,
  );
  const project: StoryboardProject | undefined = await readProjectIfPresent(fs, paths.projectJson);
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
  cards: WorkspaceCards,
  scenes: WorkspaceScenes,
  summaries: ChapterSummaryLedger,
  paths: StoryboardProjectPaths,
  sources: ReviseSceneSources,
  sceneCacheRepository: ISceneCacheRepository | undefined,
): Promise<string[]> {
  const { scene, context } = sources;
  const { threadPaths, previousSceneOrder, narration } = sources.reviseNarration;
  const narrative: NarrativeContext = await new SceneContextReader(fs, cards, scenes, summaries).buildNarrative(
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
  const priorState: StoryState = await new StoryLedger({ scenes, cards }).read(
    threadPaths.workspaceRoot,
    threadPaths.threadId,
  );

  return [
    ...canonFactLines,
    ...storyStateFactLines(priorState, scene.order, scene.body),
    ...(await loadSceneCoordinateLines(fs, sceneCacheRepository, paths, scene, context.characters)),
    ...(await loadSkeletonFactLines(fs, sceneCacheRepository, paths, scene)),
  ];
}

function buildReviseLoopContext(
  draft: Draft,
  factLines: string[],
  sources: ReviseSceneSources,
): ReviseLoopContext {
  const { scene, context, setting } = sources;

  return {
    format: draft.format,
    intent: scene.body,
    factLines,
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
  readonly caches: WorkspaceCaches;
  readonly cards: WorkspaceCards;
  readonly scenes: WorkspaceScenes;
  readonly summaries: ChapterSummaryLedger;
  readonly aiGateway: AiGateway;
  readonly providerRegistry: AiProviderRegistry;
  readonly traceRecorder: GenerationTraceRecorder;
  readonly sceneCache: ISceneCacheRepository;
  readonly revisionPlanRecorder: RevisionPlanRecorder;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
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
    const { fileSystem, caches, cards, scenes, summaries, aiGateway, traceRecorder, sceneCache } =
      this.dependencies;

    const aiService: StoryboardAiService = aiGateway.createService(request.workspaceUri);
    const reviseContext: ReviseDraftContext = await prepareReviseDraftContext(
      fileSystem,
      cards,
      scenes,
      summaries,
      new SceneNarrationResolver(fileSystem, cards, scenes, caches),
      paths,
      draftUri,
      sceneStem,
      sceneCache,
    );

    const loopResult: ReviseLoopResult = await this.runReviseLoop(
      request,
      aiService,
      reviseContext,
    );

    await this.recordRevisionRounds(paths, sceneStem, loopResult.rounds);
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

    return await new ReviseLoop({
      aiService,
      registry: providerRegistry,
      attribution,
      loopContext: reviseContext.loop,
      body: reviseContext.draft.body,
      maxIterations,
      reviseScoreThreshold,
      maxCompressionPercent,
      sectionMaxChars: this.resolveSectionMaxChars(),
      onProgress: request.onProgress,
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

  private resolveSectionMaxChars(): number {
    return resolveSceneGenerationTuning(this.dependencies.configBridge.getSceneGenerationTuning())
      .reviseSectionMaxChars;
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
