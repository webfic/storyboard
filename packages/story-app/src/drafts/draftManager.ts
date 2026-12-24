import type { DraftConfirmations } from '#app/drafts/draftConfirmations';
import type { ConfigBridge } from '@storyboard/story-settings';
import { type BeatMove, type BeatRange, type DraftHistoryArchiver, findMovesToCheck, type GenerateDraftRequest, type GenerateDraftResult, planScenePassages, type ResolvedSceneGenerationTuning, resolveSceneGenerationTuning, type SceneNarrationResolver, type ScenePassage, type SceneThreadContext } from '@storyboard/story-drafts';
import type { DraftStores } from '#app/composition/draftStores';
import { type ApplyDraftFormatRequest, type ApplyDraftFormatResult, ApplyDraftFormatUseCase } from '#app/drafts/applyDraftFormatUseCase';
import { type ApplyAugmentedDraftRequest, type AugmentDraftRequest, type AugmentDraftResult, AugmentDraftUseCase } from '#app/drafts/augmentDraftUseCase';
import { BeatLocator } from '#app/drafts/beatLocator';
import { type CheckDraftRequest, type CheckDraftResult, CheckDraftUseCase } from '#app/drafts/checkDraftUseCase';
import {
  type CheckDraftCoverageRequest,
  type CheckDraftCoverageResult,
  CheckDraftCoverageUseCase,
} from '#app/drafts/checkDraftCoverageUseCase';
import { type CondenseDraftRequest, type CondenseDraftResult, CondenseDraftUseCase } from '#app/drafts/condenseDraftUseCase';
import { type ExpandDraftRequest, type ExpandDraftResult, ExpandDraftUseCase } from '#app/drafts/expandDraftUseCase';
import { type GenerateAllDraftsOptions, type GenerateAllDraftsResult, GenerateAllDraftsUseCase } from '#app/drafts/generateAllDraftsUseCase';
import { GenerateDraftUseCase } from '#app/drafts/generateDraftUseCase';
import { type GenerateSceneBeatsRequest, type GenerateSceneBeatsResult, GenerateSceneBeatsUseCase } from '#app/drafts/generateSceneBeatsUseCase';
import { type GenerateStoryStateRequest, type GenerateStoryStateResult, GenerateStoryStateUseCase } from '#app/drafts/generateStoryStateUseCase';
import { ReviseAfterGenerateGate, type ReviseGateHooks } from '#app/drafts/reviseAfterGenerateGate';
import { ReviseDraftUseCase, type ReviseDraftWorkflowResult } from '#app/drafts/reviseDraftUseCase';
import { type SaveDraftEditRequest, type SaveDraftEditResult, SaveDraftEditUseCase } from '#app/drafts/saveDraftEditUseCase';
import { type MeasuredSceneRun, SceneRunReporter } from '#app/drafts/sceneRunReport';
import { InlineCompleter, type InlineCompletionRequest } from '#app/drafts/inlineCompleter';
import type { WorkspaceScenes } from '@storyboard/story-scenes';
import type { SceneStores } from '#app/composition/sceneStores';
import type { SceneQuestionDesk } from '#app/scenes/sceneQuestionDesk';
import { SceneOffscreenFiller } from '#app/drafts/sceneOffscreenFiller';
import type { AiGateway, StageUsage } from '@storyboard/story-ai';
import type { IWorkspaceStores } from '@storyboard/story-cache';
import type { IFileSystem, IStoryboardLogger, IWorkspaceLocator } from '@storyboard/story-host';
import type { MemoryStores } from '#app/composition/memoryStores';
import type { MemoryManager } from '#app/memory/memoryManager';
import { ProjectRepository } from '@storyboard/story-planning';
import {
  type ChapterNarrationDefaults,
  draftPath,
  getStoryboardProjectPaths,
  type ICardRepository,
  type IChronologyRepository,
  type IProjectRepository,
  type ISceneSidebarRepository,
  type SceneRoster,
  type StoryboardProjectPaths,
} from '@storyboard/story-model';
import type {
  SceneListItem,
  BeatLocation,
} from '@storyboard/story-contracts';
import {
  parseDraft,
  resolveCraftContract,
  resolveSceneTargetLengthWithOrigin,
  type Draft,
  type NarrationDirective,
  arrangeTimetable,
  findTimetableIssues,
  type SceneBeat,
  type TimetableBeat,
  type TimetableIssue,
  type SceneFile,
  type StoryboardProject,
  type SceneTargetLength,
  type StoryUri,
} from '@storyboard/story-format';

export interface DraftReading {
  readonly uri: StoryUri;
  readonly draft: Draft;
}

export type ReadyDraft = Extract<GenerateDraftResult, { readonly ok: true }>;

export interface GenerateAndReviseDraftRequest extends GenerateDraftRequest {
  readonly isReviseAllowed: boolean;
  readonly onDraftReady?: (draft: ReadyDraft) => Promise<void> | void;
  readonly onReviseProgress?: (message: string) => void;
}

export interface GenerateAndReviseDraftResult {
  readonly generation: GenerateDraftResult;
  readonly revision: ReviseDraftWorkflowResult | undefined;
  readonly usage: readonly StageUsage[];
  readonly seedHonoured?: boolean;
  readonly beatRanges?: readonly BeatRange[];
  readonly beatLocations?: readonly BeatLocation[];
}

type GeneratedThenRevisedDraft = Pick<GenerateAndReviseDraftResult, 'generation' | 'revision'>;

export interface DraftManagerDependencies {
  readonly stores: DraftStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly configBridge: ConfigBridge;
  readonly generator: string;
  readonly aiGateway: AiGateway;
  readonly scenes: SceneStores;
  readonly project: IProjectRepository;
  readonly memoryStores: MemoryStores;
  readonly memory: Pick<MemoryManager, 'summaryRefresher'>;
  readonly workspaceStores: IWorkspaceStores;
  readonly sceneQuestions: SceneQuestionDesk;
  readonly cards: ICardRepository;
  readonly chronology: IChronologyRepository;
  readonly confirmations: DraftConfirmations;
}

type DraftEditingParts = Pick<
  DraftManagerParts,
  | 'applyDraftFormatUseCase'
  | 'checkDraftUseCase'
  | 'checkDraftCoverageUseCase'
  | 'augmentDraftUseCase'
  | 'condenseDraftUseCase'
  | 'expandDraftUseCase'
  | 'inlineCompleter'
  | 'saveDraftEditUseCase'
>;

export interface DraftManagerParts {
  readonly generateDraftUseCase: GenerateDraftUseCase;
  readonly generateAllDraftsUseCase: GenerateAllDraftsUseCase;
  readonly generateSceneBeatsUseCase: GenerateSceneBeatsUseCase;
  readonly generateStoryStateUseCase: GenerateStoryStateUseCase;
  readonly reviseDraftUseCase: ReviseDraftUseCase;
  readonly reviseAfterGenerateGate: ReviseAfterGenerateGate;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
  readonly applyDraftFormatUseCase: ApplyDraftFormatUseCase;
  readonly checkDraftUseCase: CheckDraftUseCase;
  readonly checkDraftCoverageUseCase: CheckDraftCoverageUseCase;
  readonly augmentDraftUseCase: AugmentDraftUseCase;
  readonly condenseDraftUseCase: CondenseDraftUseCase;
  readonly expandDraftUseCase: ExpandDraftUseCase;
  readonly inlineCompleter: InlineCompleter;
  readonly saveDraftEditUseCase: SaveDraftEditUseCase;
  readonly configBridge: ConfigBridge;
  readonly sceneSidebarRepository: ISceneSidebarRepository;
  readonly fileSystem: IFileSystem;
  readonly scenes: WorkspaceScenes;
  readonly sceneNarration: SceneNarrationResolver;
  readonly sceneRunReporter: SceneRunReporter;
  readonly confirmations: DraftConfirmations;
}

export class DraftManager {
  public readonly scenes: ISceneSidebarRepository;
  private readonly deps: DraftManagerParts;

  public constructor(dependencies: DraftManagerDependencies) {
    this.deps = this.buildParts(dependencies);
    this.scenes = this.deps.sceneSidebarRepository;
  }

  public get draftGenerator(): GenerateDraftUseCase {
    return this.deps.generateDraftUseCase;
  }

  public get draftReviser(): ReviseDraftUseCase {
    return this.deps.reviseDraftUseCase;
  }

  public get confirmations(): DraftConfirmations {
    return this.deps.confirmations;
  }

  public async listScenes(workspaceRoot: StoryUri): Promise<SceneListItem[]> {
    return await this.scenes.list(workspaceRoot);
  }

  public async loadSceneRoster(workspaceRoot: StoryUri): Promise<SceneRoster> {
    return await this.deps.scenes.loadRoster(workspaceRoot);
  }

  public async readScene(
    workspaceRoot: StoryUri,
    sceneReference: string,
  ): Promise<SceneFile | undefined> {
    return await this.deps.scenes.read(workspaceRoot, sceneReference);
  }

  public async readDraft(
    workspaceRoot: StoryUri,
    sceneStem: string,
  ): Promise<DraftReading | undefined> {
    const uri: StoryUri = draftPath(workspaceRoot, sceneStem);

    if (!(await this.deps.fileSystem.exists(uri))) {
      return undefined;
    }

    const text: string = new TextDecoder().decode(await this.deps.fileSystem.readFile(uri));
    return { uri, draft: parseDraft(text) };
  }

  public generate(request: GenerateDraftRequest): Promise<GenerateDraftResult> {
    return this.deps.generateDraftUseCase.execute(request);
  }

  public generateAll(request: GenerateAllDraftsOptions = {}): Promise<GenerateAllDraftsResult> {
    return this.deps.generateAllDraftsUseCase.execute(request);
  }

  public generateBeats(request: GenerateSceneBeatsRequest): Promise<GenerateSceneBeatsResult> {
    return this.deps.generateSceneBeatsUseCase.execute(request);
  }

  public async generateAndRevise(
    request: GenerateAndReviseDraftRequest,
  ): Promise<GenerateAndReviseDraftResult> {
    const { outcome, report }: MeasuredSceneRun<GeneratedThenRevisedDraft> =
      await this.deps.sceneRunReporter.measure(
        () => this.generateThenRevise(request),
        (run) => run.generation,
      );

    return { ...outcome, ...report };
  }

  private async generateThenRevise(
    request: GenerateAndReviseDraftRequest,
  ): Promise<GeneratedThenRevisedDraft> {
    const { isReviseAllowed, onDraftReady, onReviseProgress, ...generateRequest } = request;
    let revision: ReviseDraftWorkflowResult | undefined;
    const generation: GenerateDraftResult = await this.generate({
      ...generateRequest,
      ...(isReviseAllowed ? { reviseFollows: 'when-enabled' } : {}),
      onDraftSaved: async (draft, onReviewChecksSent): Promise<void> => {
        await onDraftReady?.(draft);
        if (isReviseAllowed) {
          revision = await this.deps.reviseAfterGenerateGate.maybeRunAfterGenerate(request.sceneUri, {
            onProgress: onReviseProgress,
            onChecksSent: onReviewChecksSent,
            shouldCancel: request.shouldCancel,
          });
        }
      },
    });

    if (generation.kind === 'cache_hit') {
      await onDraftReady?.(generation);
    }

    return { generation, revision };
  }

  public reviseScene(
    workspaceUri: StoryUri,
    sceneStem: string,
    hooks: ReviseGateHooks = {},
  ): Promise<ReviseDraftWorkflowResult | undefined> {
    return this.deps.reviseAfterGenerateGate.runForScene(workspaceUri, sceneStem, hooks);
  }

  public check(request: CheckDraftRequest): Promise<CheckDraftResult> {
    return this.deps.checkDraftUseCase.execute(request);
  }

  public checkCoverage(request: CheckDraftCoverageRequest): Promise<CheckDraftCoverageResult> {
    return this.deps.checkDraftCoverageUseCase.execute(request);
  }

  public applyFormat(request: ApplyDraftFormatRequest): Promise<ApplyDraftFormatResult> {
    return this.deps.applyDraftFormatUseCase.execute(request);
  }

  public prepareAugmentation(request: AugmentDraftRequest): Promise<AugmentDraftResult> {
    return this.deps.augmentDraftUseCase.prepareAugmentedDraft(request);
  }

  public applyAugmentation(request: ApplyAugmentedDraftRequest): Promise<void> {
    return this.deps.augmentDraftUseCase.applyAugmentedDraft(request);
  }

  public archiveDraft(
    workspaceRoot: StoryUri,
    sceneStem: string,
    draftUri?: StoryUri,
  ): Promise<string | undefined> {
    return this.deps.draftHistoryArchiver.archive(
      workspaceRoot,
      sceneStem,
      draftUri,
    );
  }

  public condense(request: CondenseDraftRequest): Promise<CondenseDraftResult> {
    return this.deps.condenseDraftUseCase.execute(request);
  }

  public expand(request: ExpandDraftRequest): Promise<ExpandDraftResult> {
    return this.deps.expandDraftUseCase.execute(request);
  }

  public completeInline(request: InlineCompletionRequest): Promise<string> {
    return this.deps.inlineCompleter.complete(request);
  }

  public saveEdit(request: SaveDraftEditRequest): Promise<SaveDraftEditResult> {
    return this.deps.saveDraftEditUseCase.execute(request);
  }

  public generateStoryState(request: GenerateStoryStateRequest): Promise<GenerateStoryStateResult> {
    return this.deps.generateStoryStateUseCase.execute(request);
  }

  public async resolveSceneNarration(
    workspaceRoot: StoryUri,
    scene: SceneFile,
  ): Promise<NarrationDirective | undefined> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const resolver: SceneNarrationResolver = this.deps.sceneNarration;
    const chapterDefaults: ChapterNarrationDefaults = await resolver.readChapterDefaults(
      paths,
      scene.order,
    );

    return await resolver.resolveNarration(
      paths,
      scene,
      await this.readProject(paths),
      chapterDefaults,
    );
  }

  public async resolveSceneThread(
    workspaceRoot: StoryUri,
    scene: SceneFile,
  ): Promise<SceneThreadContext> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const resolver: SceneNarrationResolver = this.deps.sceneNarration;
    const chapterDefaults: ChapterNarrationDefaults = await resolver.readChapterDefaults(
      paths,
      scene.order,
    );

    return await resolver.resolveThread(
      paths,
      scene,
      await this.readProject(paths),
      chapterDefaults.thread,
    );
  }

  private readProject(paths: StoryboardProjectPaths): Promise<StoryboardProject> {
    return new ProjectRepository(this.deps.fileSystem).read(paths.projectJson);
  }

  public planScenePassages(scene: SceneFile): readonly ScenePassage[] | undefined {
    return planScenePassages(
      scene.card.beats,
      (ref) => ref,
      this.resolveTuning().sceneBreakTimeJumpMinutes,
    );
  }

  public findMovesToCheck(beats: readonly SceneBeat[] | undefined): readonly BeatMove[] {
    const tuning: ResolvedSceneGenerationTuning = this.resolveTuning();

    return findMovesToCheck(beats, {
      minimumMinutes: tuning.beatMoveMinimumMinutes,
      minimumSkippedBeats: tuning.beatMoveMinimumSkippedBeats,
    });
  }

  public arrangeTimetable(beats: readonly SceneBeat[] | undefined): readonly TimetableBeat[] {
    return arrangeTimetable(beats ?? [], { jumpMinutes: this.resolveTuning().sceneBreakTimeJumpMinutes });
  }

  public findTimesToCheck(beats: readonly SceneBeat[] | undefined): readonly TimetableIssue[] {
    return findTimetableIssues(this.arrangeTimetable(beats));
  }

  private resolveTuning(): ResolvedSceneGenerationTuning {
    return resolveSceneGenerationTuning(this.deps.configBridge.getSceneGenerationTuning());
  }

  public async resolveSceneTargetLength(
    workspaceRoot: StoryUri,
    scene: SceneFile,
  ): Promise<SceneTargetLength | undefined> {
    const project: StoryboardProject = await this.readProject(getStoryboardProjectPaths(workspaceRoot));

    return resolveSceneTargetLengthWithOrigin(
      scene.frontmatter.targetWordCount,
      scene.body,
      resolveCraftContract(project.setting?.craftContract).sceneLengthMultiplier,
    );
  }

  private buildParts(dependencies: DraftManagerDependencies): DraftManagerParts {
    const { stores, fileSystem, logger, workspaceLocator, configBridge, aiGateway } = dependencies;
    const sceneRunReporter: SceneRunReporter = this.createSceneRunReporter(dependencies);
    const { confirmations } = dependencies;
    const generateDraftUseCase: GenerateDraftUseCase = this.createGenerateDraftUseCase(dependencies, confirmations);
    const reviseDraftUseCase: ReviseDraftUseCase = this.createReviseDraftUseCase(dependencies);
    const reviseAfterGenerateGate: ReviseAfterGenerateGate = new ReviseAfterGenerateGate({
      logger,
      fileSystem,
      workspaceLocator,
      configBridge,
      revisionPlanRecorder: stores.revisionPlanRecorder,
      reviseDraftUseCase,
    });

    return {
      generateDraftUseCase,
      generateAllDraftsUseCase: new GenerateAllDraftsUseCase({
        logger,
        sceneBatches: stores.sceneBatches,
        generateDraftUseCase,
        reviseAfterGenerateGate,
        sceneRunReporter,
        usageMeter: aiGateway.usage,
      }),
      generateSceneBeatsUseCase: new GenerateSceneBeatsUseCase({
        logger,
        configBridge,
        aiGateway,
        scenes: dependencies.scenes.bundles,
        sceneContext: dependencies.memoryStores.sceneContext,
        questions: dependencies.sceneQuestions,
        offscreen: this.createOffscreenFiller(dependencies),
      }),
      generateStoryStateUseCase: this.createGenerateStoryStateUseCase(dependencies, confirmations),
      reviseDraftUseCase,
      reviseAfterGenerateGate,
      draftHistoryArchiver: stores.draftHistoryArchiver,
      ...this.createEditingParts(dependencies),
      configBridge,
      sceneSidebarRepository: stores.sceneSidebar,
      confirmations,
      fileSystem,
      scenes: dependencies.scenes.bundles,
      sceneNarration: stores.sceneNarration,
      sceneRunReporter,
    };
  }

  private createOffscreenFiller(dependencies: DraftManagerDependencies): SceneOffscreenFiller {
    return new SceneOffscreenFiller({
      aiGateway: dependencies.aiGateway,
      scenes: dependencies.scenes.bundles,
      cards: dependencies.cards,
      chronology: dependencies.chronology,
      findMoves: (beats) => this.findMovesToCheck(beats),
    });
  }

  private createSceneRunReporter(dependencies: DraftManagerDependencies): SceneRunReporter {
    const { logger, aiGateway } = dependencies;

    return new SceneRunReporter({
      usageMeter: aiGateway.usage,
      fileSystem: dependencies.fileSystem,
      configBridge: dependencies.configBridge,
      beatLocator: new BeatLocator({ logger, aiGateway, traceRecorder: aiGateway.traces }),
    });
  }

  private createGenerateDraftUseCase(
    dependencies: DraftManagerDependencies,
    confirmations: DraftConfirmations,
  ): GenerateDraftUseCase {
    const { stores, memoryStores, aiGateway } = dependencies;

    return new GenerateDraftUseCase({
      logger: dependencies.logger,
      fileSystem: dependencies.fileSystem,
      workspaceLocator: dependencies.workspaceLocator,
      configBridge: dependencies.configBridge,
      generator: dependencies.generator,
      workspaceStores: dependencies.workspaceStores,
      scenes: dependencies.scenes.bundles,
      aiGateway,
      traceRecorder: aiGateway.traces,
      drafts: stores.drafts,
      sceneCache: memoryStores.sceneCache,
      project: dependencies.project,
      sceneContext: memoryStores.sceneContext,
      storyLedger: memoryStores.storyLedger,
      sceneInputHasher: memoryStores.sceneInputHasher,
      sceneNarration: stores.sceneNarration,
      chapterOutlines: dependencies.scenes.chapters,
      chapterSummaryLedger: memoryStores.summaries,
      draftInputRecord: memoryStores.draftInputRecord,
      sceneMemory: memoryStores.sceneMemory,
      draftHistoryArchiver: stores.draftHistoryArchiver,
      chapterSummaryRefresher: dependencies.memory.summaryRefresher,
      chronologyTeller: memoryStores.chronologyTeller,
      confirmations,
    });
  }

  private createReviseDraftUseCase(dependencies: DraftManagerDependencies): ReviseDraftUseCase {
    const { stores, memoryStores, aiGateway } = dependencies;

    return new ReviseDraftUseCase({
      logger: dependencies.logger,
      fileSystem: dependencies.fileSystem,
      configBridge: dependencies.configBridge,
      generator: dependencies.generator,
      project: dependencies.project,
      scenes: dependencies.scenes.bundles,
      sceneContext: memoryStores.sceneContext,
      storyLedger: memoryStores.storyLedger,
      sceneNarration: stores.sceneNarration,
      aiGateway,
      providerRegistry: aiGateway.registry,
      traceRecorder: aiGateway.traces,
      sceneCache: memoryStores.sceneCache,
      revisionPlanRecorder: stores.revisionPlanRecorder,
      draftHistoryArchiver: stores.draftHistoryArchiver,
      chronologyTeller: memoryStores.chronologyTeller,
    });
  }

  private createGenerateStoryStateUseCase(
    dependencies: DraftManagerDependencies,
    confirmations: DraftConfirmations,
  ): GenerateStoryStateUseCase {
    const { stores, memoryStores, aiGateway } = dependencies;

    return new GenerateStoryStateUseCase({
      logger: dependencies.logger,
      fileSystem: dependencies.fileSystem,
      workspaceLocator: dependencies.workspaceLocator,
      configBridge: dependencies.configBridge,
      scenes: dependencies.scenes.bundles,
      aiGateway,
      traceRecorder: aiGateway.traces,
      project: dependencies.project,
      drafts: stores.drafts,
      sceneContext: memoryStores.sceneContext,
      storyLedger: memoryStores.storyLedger,
      sceneInputHasher: memoryStores.sceneInputHasher,
      sceneNarration: stores.sceneNarration,
      chapterOutlines: dependencies.scenes.chapters,
      chapterSummaryLedger: memoryStores.summaries,
      chronologyTeller: memoryStores.chronologyTeller,
      confirmations,
    });
  }

  private createEditingParts(dependencies: DraftManagerDependencies): DraftEditingParts {
    const { logger, fileSystem, configBridge, aiGateway, project } = dependencies;
    const scenes: WorkspaceScenes = dependencies.scenes.bundles;
    const { sceneContext } = dependencies.memoryStores;
    const { draftHistoryArchiver } = dependencies.stores;

    return {
      applyDraftFormatUseCase: new ApplyDraftFormatUseCase({
        logger,
        fileSystem,
        generator: dependencies.generator,
        aiGateway,
        project,
      }),
      checkDraftUseCase: new CheckDraftUseCase({ logger, scenes, sceneContext, aiGateway }),
      checkDraftCoverageUseCase: new CheckDraftCoverageUseCase({ logger, scenes, aiGateway }),
      augmentDraftUseCase: new AugmentDraftUseCase({
        logger,
        scenes,
        project,
        sceneContext,
        aiGateway,
        draftHistoryArchiver,
      }),
      condenseDraftUseCase: new CondenseDraftUseCase({
        logger,
        configBridge,
        scenes,
        sceneContext,
        aiGateway,
      }),
      expandDraftUseCase: new ExpandDraftUseCase({ logger, aiGateway }),
      inlineCompleter: new InlineCompleter({ aiGateway }),
      saveDraftEditUseCase: new SaveDraftEditUseCase({ fileSystem, draftHistoryArchiver }),
    };
  }
}
