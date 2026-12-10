import type { ConfigBridge } from '@storyboard/story-settings';
import type { BeatRange } from '#drafts/pipeline/beatRanges';
import { type ScenePassage, planScenePassages } from '#drafts/pipeline/sceneBreakPlan';
import { type ResolvedSceneGenerationTuning, resolveSceneGenerationTuning } from '#drafts/pipeline/sceneGenerationTuning';
import type { ISceneSidebarRepository } from '#drafts/ports/sceneSidebarRepository';
import type { DraftHistoryArchiver } from '#drafts/stores/draftHistoryArchiver';
import type { SceneNarrationResolver, ChapterNarrationDefaults, SceneThreadContext } from '#drafts/stores/sceneNarrationResolver';
import type { ApplyDraftFormatRequest, ApplyDraftFormatResult, ApplyDraftFormatUseCase } from '#drafts/useCases/applyDraftFormatUseCase';
import type { ApplyAugmentedDraftRequest, AugmentDraftRequest, AugmentDraftResult, AugmentDraftUseCase } from '#drafts/useCases/augmentDraftUseCase';
import type { CheckDraftRequest, CheckDraftResult, CheckDraftUseCase } from '#drafts/useCases/checkDraftUseCase';
import type { CondenseDraftRequest, CondenseDraftResult, CondenseDraftUseCase } from '#drafts/useCases/condenseDraftUseCase';
import type { GenerateDraftRequest, GenerateDraftResult } from '#drafts/useCases/draftGenerationContract';
import type { ExpandDraftRequest, ExpandDraftResult, ExpandDraftUseCase } from '#drafts/useCases/expandDraftUseCase';
import type { GenerateAllDraftsOptions, GenerateAllDraftsResult, GenerateAllDraftsUseCase } from '#drafts/useCases/generateAllDraftsUseCase';
import type { GenerateDraftUseCase } from '#drafts/useCases/generateDraftUseCase';
import type { GenerateSceneBeatsRequest, GenerateSceneBeatsResult, GenerateSceneBeatsUseCase } from '#drafts/useCases/generateSceneBeatsUseCase';
import type { GenerateStoryStateRequest, GenerateStoryStateResult, GenerateStoryStateUseCase } from '#drafts/useCases/generateStoryStateUseCase';
import type { ReviseAfterGenerateGate, ReviseGateHooks } from '#drafts/useCases/reviseAfterGenerateGate';
import type { ReviseDraftRequest, ReviseDraftUseCase, ReviseDraftWorkflowResult } from '#drafts/useCases/reviseDraftUseCase';
import type { SaveDraftEditRequest, SaveDraftEditResult, SaveDraftEditUseCase } from '#drafts/useCases/saveDraftEditUseCase';
import type { MeasuredSceneRun, SceneRunReporter } from '#drafts/useCases/sceneRunReport';
import type { InlineCompleter, InlineCompletionRequest } from '#drafts/useCases/inlineCompleter';
import type { WorkspaceScenes, SceneRoster } from '@storyboard/story-scenes';
import type { StageUsage } from '@storyboard/story-ai';
import type { IFileSystem } from '@storyboard/story-host';
import { ProjectRepository } from '@storyboard/story-planning';
import {
  draftPath,
  getStoryboardProjectPaths,
  parseDraft,
  resolveCraftContract,
  resolveSceneTargetLengthWithOrigin,
  type Draft,
  type NarrationDirective,
  type SceneFile,
  type StoryboardProject,
  type StoryboardProjectPaths,
  type SceneListItem,
  type SceneTargetLength,
  type StoryUri,
  type BeatLocation,
} from '@storyboard/story-model';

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
  readonly generateDraftUseCase: GenerateDraftUseCase;
  readonly generateAllDraftsUseCase: GenerateAllDraftsUseCase;
  readonly generateSceneBeatsUseCase: GenerateSceneBeatsUseCase;
  readonly generateStoryStateUseCase: GenerateStoryStateUseCase;
  readonly reviseDraftUseCase: ReviseDraftUseCase;
  readonly reviseAfterGenerateGate: ReviseAfterGenerateGate;
  readonly draftHistoryArchiver: DraftHistoryArchiver;
  readonly applyDraftFormatUseCase: ApplyDraftFormatUseCase;
  readonly checkDraftUseCase: CheckDraftUseCase;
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
}

export class DraftManager {
  public readonly scenes: ISceneSidebarRepository;

  public constructor(private readonly deps: DraftManagerDependencies) {
    this.scenes = deps.sceneSidebarRepository;
  }

  public get draftGenerator(): GenerateDraftUseCase {
    return this.deps.generateDraftUseCase;
  }

  public get draftReviser(): ReviseDraftUseCase {
    return this.deps.reviseDraftUseCase;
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

  public revise(request: ReviseDraftRequest): Promise<ReviseDraftWorkflowResult> {
    return this.deps.reviseDraftUseCase.execute(request);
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
    const generation: GenerateDraftResult = await this.generate({
      ...generateRequest,
      ...(isReviseAllowed ? { reviseFollows: 'when-enabled' } : {}),
    });

    if (!generation.ok) {
      return { generation, revision: undefined };
    }

    await onDraftReady?.(generation);

    const isFreshDraft: boolean = generation.kind === 'generated';
    const revision: ReviseDraftWorkflowResult | undefined =
      isFreshDraft && isReviseAllowed
        ? await this.deps.reviseAfterGenerateGate.maybeRunAfterGenerate(request.sceneUri, {
            onProgress: onReviseProgress,
            shouldCancel: request.shouldCancel,
          })
        : undefined;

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
    const tuning: ResolvedSceneGenerationTuning = resolveSceneGenerationTuning(
      this.deps.configBridge.getSceneGenerationTuning(),
    );

    return planScenePassages(scene.card.beats, (ref) => ref, tuning.sceneBreakTimeJumpMinutes);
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
}
