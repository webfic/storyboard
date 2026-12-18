import type { DraftConfirmations } from '#app/drafts/draftConfirmations';
import {
  type ChapterNarrationDefaults,
  deriveSceneGrounding,
  hasStoryboardProjectAt,
  type IChapterOutlineStore,
  type IChapterSummaryLedger,
  type IProjectRepository,
  type ISceneRepository,
  sceneCacheFilePath,
  sceneContextPaths,
  draftPath,
  getStoryboardProjectPaths,
  isDirectSceneCardFile,
  computeSceneInputHash,
  sceneNarrationHashInput,
} from '@storyboard/story-model';
import { chronologyHashInput, type ChronologyTelling } from '@storyboard/story-chronology';
import {
  formatBibleFactLines,
  parseSceneFileName,
  type ChronologyHashInput,
  SceneParseError,
  type NarrationDirective,
  findUnknownBeatCast,
  type NarrativeContext,
  type SceneContext,
  type SceneContextWorkspacePaths,
  type SceneFile,
  type StoryboardProject,
  type StoryUri,
  type StoryWorkspaceFolder,
  type StoryStateEntry,
} from '@storyboard/story-format';
import type {
  DraftGenerationStepId,
} from '@storyboard/story-contracts';
import { type GenerateDraftRequest, type GenerateDraftResult, type IDraftRepository, resolveSceneBreakJoiner, type SceneNarrationResolver, type SceneThreadContext } from '@storyboard/story-drafts';
import type { SceneContextReader } from '#app/memory/sceneContextReader';
import {
  focalOf,
  tellingOf,
  warningOf,
  type SceneChronologyReading,
  type SceneChronologyTeller,
} from '#app/chronology/sceneChronologyTeller';
import type { SceneInputHasher } from '#app/memory/sceneInputHasher';
import type { StoryLedger } from '@storyboard/story-memory';
import type { AiGateway } from '@storyboard/story-ai';
import type { GenerationTraceRecorder } from '@storyboard/story-ai';
import type { IFileSystem } from '@storyboard/story-host';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type { IWorkspaceLocator } from '@storyboard/story-host';
import type { ConfigBridge } from '@storyboard/story-settings';

import { SceneBeatsResolver } from '#app/drafts/resolveSceneBeats';
import { StoryMemoryAuditor, type StoryMemoryAudit } from '#app/memory/storyMemoryAuditor';
import { ChapterMemoryAuditor, type ChapterMemoryAudit } from '#app/memory/chapterMemoryAuditor';

export interface SceneGenerationInputs {
  readonly workspaceFolder: StoryWorkspaceFolder;
  readonly paths: ReturnType<typeof getStoryboardProjectPaths>;
  readonly threadPaths: ReturnType<typeof getStoryboardProjectPaths>;
  readonly threadId: string;
  readonly narration: NarrationDirective | undefined;
  readonly scene: Awaited<ReturnType<ISceneRepository['readByUri']>>;
  readonly project: Awaited<ReturnType<IProjectRepository['read']>>;
  readonly context: SceneContext;
  readonly previousContext: string | undefined;
  readonly canonFactLines: readonly string[];
  readonly characterKnowledge: ReadonlyMap<string, readonly string[]> | undefined;
  readonly characterRelations: ReadonlyMap<string, readonly string[]> | undefined;
  readonly sceneBreakJoiner: string | undefined;
  readonly chronology: ChronologyTelling | undefined;
  readonly inputHash: string;
  readonly warnings: readonly string[];
  readonly draftUri: StoryUri;
  readonly cacheUri: StoryUri;
}

export type SceneGenerationInputsResult =
  | { readonly ok: false; readonly result: GenerateDraftResult }
  | { readonly ok: true; readonly inputs: SceneGenerationInputs };

export type WorkflowFailureRequest = Pick<GenerateDraftRequest, 'suppressLoggerPanel'>;

export type SceneGenerationInputsRequest = Pick<
  GenerateDraftRequest,
  'skipSceneBeats' | 'suppressLoggerPanel' | 'allowUnconfirmed'
>;

export interface SceneGenerationInputsLoaderDependencies {
  readonly logger: IStoryboardLogger;
  readonly fileSystem: IFileSystem;
  readonly workspaceLocator: IWorkspaceLocator;
  readonly configBridge: ConfigBridge;
  readonly scenes: ISceneRepository;
  readonly aiGateway: AiGateway;
  readonly traceRecorder: GenerationTraceRecorder;
  readonly project: IProjectRepository;
  readonly drafts: IDraftRepository;
  readonly sceneContext: SceneContextReader;
  readonly storyLedger: StoryLedger;
  readonly sceneInputHasher: SceneInputHasher;
  readonly sceneNarration: SceneNarrationResolver;
  readonly chapterOutlines: IChapterOutlineStore;
  readonly chapterSummaryLedger: IChapterSummaryLedger;
  readonly chronologyTeller: Pick<SceneChronologyTeller, 'tell'>;
  readonly confirmations?: DraftConfirmations;
}

type SceneGenerationTargetResult =
  | { readonly ok: false; readonly result: GenerateDraftResult }
  | {
      readonly ok: true;
      readonly workspaceFolder: StoryWorkspaceFolder;
      readonly paths: ReturnType<typeof getStoryboardProjectPaths>;
      readonly fileName: string;
    };

export class WorkflowFailureReporter {
  public constructor(private readonly logger: IStoryboardLogger) {}

  public report(
    request: WorkflowFailureRequest,
    logMessage: string,
    error: unknown,
    userMessage: string,
  ): GenerateDraftResult {
    this.logger.error(logMessage, error);

    if (!request.suppressLoggerPanel) {
      this.logger.show();
    }

    return { ok: false, kind: 'failed', message: userMessage };
  }
}

interface InputsFailure {
  ok: false;
  result: GenerateDraftResult;
}

function inputsFailure(message: string): InputsFailure {
  return { ok: false, result: { ok: false, kind: 'failed', message } };
}

type SceneAndProjectResult =
  | { readonly ok: false; readonly result: GenerateDraftResult }
  | {
      readonly ok: true;
      readonly scene: Awaited<ReturnType<ISceneRepository['readByUri']>>;
      readonly project: Awaited<ReturnType<IProjectRepository['read']>>;
    };

type SceneContextBundleResult =
  | { readonly ok: false; readonly result: GenerateDraftResult }
  | {
      readonly ok: true;
      readonly scene: Awaited<ReturnType<ISceneRepository['readByUri']>>;
      readonly context: SceneContext;
      readonly previousContext: string | undefined;
      readonly canonFactLines: readonly string[];
      readonly characterKnowledge: ReadonlyMap<string, readonly string[]> | undefined;
      readonly characterRelations: ReadonlyMap<string, readonly string[]> | undefined;
      readonly sceneBreakJoiner: string | undefined;
      readonly chronology: ChronologyTelling | undefined;
      readonly inputHash: string;
      readonly warnings: readonly string[];
      readonly threadPaths: ReturnType<typeof getStoryboardProjectPaths>;
      readonly threadId: string;
      readonly narration: NarrationDirective | undefined;
    };

type ProjectPaths = ReturnType<typeof getStoryboardProjectPaths>;
type GenerationProject = Awaited<ReturnType<IProjectRepository['read']>>;

type BaseSceneContextResult = InputsFailure | { readonly ok: true; readonly context: SceneContext };

interface SceneThreadSetup {
  readonly thread: SceneThreadContext;
  readonly narration: NarrationDirective | undefined;
  readonly sceneBreakJoiner: string | undefined;
  readonly staleWarnings: readonly (string | undefined)[];
  readonly chronology: SceneChronologyReading;
}

export class SceneGenerationInputsLoader {
  private readonly beatsResolver: SceneBeatsResolver;
  private readonly failureReporter: WorkflowFailureReporter;

  public constructor(private readonly dependencies: SceneGenerationInputsLoaderDependencies) {
    this.beatsResolver = new SceneBeatsResolver(dependencies);
    this.failureReporter = new WorkflowFailureReporter(dependencies.logger);
  }

  public async load(
    sceneUri: StoryUri,
    request: SceneGenerationInputsRequest,
  ): Promise<SceneGenerationInputsResult> {
    const target: SceneGenerationTargetResult = await this.resolveSceneGenerationTarget(sceneUri);
    if (!target.ok) {
      return target;
    }

    const { workspaceFolder, paths, fileName } = target;

    const loaded: SceneAndProjectResult = await this.loadSceneAndProject(
      sceneUri,
      fileName,
      paths,
      request,
    );
    if (!loaded.ok) {
      return loaded;
    }

    const { project } = loaded;

    const contextResult: SceneContextBundleResult = await this.loadSceneContextBundle(
      paths,
      sceneUri,
      loaded.scene,
      project,
      request,
    );
    if (!contextResult.ok) {
      return contextResult;
    }

    const { scene, context, previousContext, sceneBreakJoiner, inputHash } = contextResult;

    return {
      ok: true,
      inputs: {
        workspaceFolder,
        paths,
        threadPaths: contextResult.threadPaths,
        threadId: contextResult.threadId,
        narration: contextResult.narration,
        scene,
        project,
        context,
        previousContext,
        characterKnowledge: contextResult.characterKnowledge,
        characterRelations: contextResult.characterRelations,
        canonFactLines: contextResult.canonFactLines,
        sceneBreakJoiner,
        chronology: contextResult.chronology,
        inputHash,
        warnings: contextResult.warnings,
        draftUri: draftPath(workspaceFolder.uri, scene.stem),
        cacheUri: sceneCacheFilePath(paths, scene),
      },
    };
  }

  private async resolveSceneGenerationTarget(
    sceneUri: StoryUri,
  ): Promise<SceneGenerationTargetResult> {
    const { workspaceLocator, fileSystem } = this.dependencies;
    const workspaceFolder: StoryWorkspaceFolder | undefined = workspaceLocator.folderFor(sceneUri);

    if (!workspaceFolder) {
      return inputsFailure('씬 파일이 속한 워크스페이스 폴더를 찾을 수 없습니다.');
    }

    if (!(await hasStoryboardProjectAt(workspaceFolder.uri, (uri) => fileSystem.exists(uri)))) {
      return inputsFailure(
        'Storyboard 프로젝트(.storyboard/project.json)가 없습니다. 먼저 초기화해 주세요.',
      );
    }

    if (!isDirectSceneCardFile(sceneUri, workspaceFolder)) {
      return inputsFailure(
        'Storyboard 씬 파일만 처리할 수 있습니다. `scene/NN-slug.card` 형식의 파일을 선택하거나 해당 파일을 편집기에서 연 뒤 다시 시도해 주세요.',
      );
    }

    const fileName: string = sceneUri.path.split('/').pop() ?? '';

    if (!parseSceneFileName(fileName)) {
      return inputsFailure('씬 파일명은 `NN-slug.card` 형식이어야 합니다.');
    }

    return {
      ok: true,
      workspaceFolder,
      paths: getStoryboardProjectPaths(workspaceFolder.uri),
      fileName,
    };
  }

  private async loadSceneAndProject(
    sceneUri: StoryUri,
    fileName: string,
    paths: ReturnType<typeof getStoryboardProjectPaths>,
    request: WorkflowFailureRequest,
  ): Promise<SceneAndProjectResult> {
    let scene: SceneFile;
    try {
      scene = await this.dependencies.scenes.readByUri(sceneUri);
    } catch (error) {
      if (error instanceof SceneParseError) {
        return inputsFailure(`씬 파일을 읽을 수 없습니다: ${error.message}`);
      }

      return {
        ok: false,
        result: this.failureReporter.report(
          request,
          'Failed to read scene file',
          error,
          '씬 파일을 읽는 중 오류가 발생했습니다. Output 패널을 확인해 주세요.',
        ),
      };
    }

    let project: StoryboardProject;
    try {
      project = await this.dependencies.project.read(paths.projectJson);
    } catch (error) {
      return {
        ok: false,
        result: this.failureReporter.report(
          request,
          'Failed to read project.json',
          error,
          'project.json을 읽을 수 없습니다. Output 패널을 확인해 주세요.',
        ),
      };
    }

    return { ok: true, scene, project };
  }

  private async loadSceneContextBundle(
    paths: ProjectPaths,
    sceneUri: StoryUri,
    rawScene: Awaited<ReturnType<ISceneRepository['readByUri']>>,
    project: GenerationProject,
    request: SceneGenerationInputsRequest,
  ): Promise<SceneContextBundleResult> {
    const built: BaseSceneContextResult = await this.buildBaseSceneContext(paths, rawScene, request);
    if (!built.ok) {
      return built;
    }

    const scene: SceneFile | undefined = await this.resolveGeneratedScene(
      paths,
      sceneUri,
      rawScene,
      built.context,
      request,
    );
    if (scene === undefined) {
      return { ok: false, result: { ok: false, kind: 'cancelled' } };
    }
    const context: SceneContext = { ...built.context, scene };

    const setup: SceneThreadSetup = await this.resolveSceneThreadSetup(paths, scene, project);
    const narrativeContext: NarrativeContext = await this.loadSceneNarrative(
      setup.thread,
      setup.narration,
      context,
      await this.unconfirmedEntries(paths.workspaceRoot, scene, setup.thread, request),
    );

    return assembleSceneContextBundle(scene, context, project, setup, narrativeContext);
  }

  private async buildBaseSceneContext(
    paths: ProjectPaths,
    rawScene: Awaited<ReturnType<ISceneRepository['readByUri']>>,
    request: WorkflowFailureRequest,
  ): Promise<BaseSceneContextResult> {
    const ctxPaths: SceneContextWorkspacePaths = sceneContextPaths(paths);

    try {
      const context: SceneContext = await this.dependencies.sceneContext.build(ctxPaths, rawScene);
      return { ok: true, context };
    } catch (error) {
      return {
        ok: false,
        result: this.failureReporter.report(
          request,
          'Failed to build scene context',
          error,
          '씬 컨텍스트를 구성하지 못했습니다. Output 패널을 확인해 주세요.',
        ),
      };
    }
  }

  private async resolveGeneratedScene(
    paths: ProjectPaths,
    sceneUri: StoryUri,
    rawScene: Awaited<ReturnType<ISceneRepository['readByUri']>>,
    builtContext: SceneContext,
    request: SceneGenerationInputsRequest,
  ): Promise<SceneFile | undefined> {
    const groundedScene: SceneFile = withDerivedGrounding(rawScene, builtContext.background);
    if (request.skipSceneBeats) {
      return groundedScene;
    }

    const beatsStep: DraftGenerationStepId = 'resolveSceneBeats';
    const beatScene: SceneFile = await this.dependencies.traceRecorder.runStage(
      paths.workspaceRoot,
      beatsStep,
      () =>
        this.beatsResolver.resolve(
          { workspaceRoot: paths.workspaceRoot, sceneUri },
          groundedScene,
          builtContext.characters,
        ),
    );
    return withDerivedGrounding(
      { ...beatScene, frontmatter: rawScene.frontmatter },
      builtContext.background,
    );
  }

  private async resolveSceneThreadSetup(
    paths: ProjectPaths,
    scene: SceneFile,
    project: GenerationProject,
  ): Promise<SceneThreadSetup> {
    const { sceneNarration: narrationResolver, configBridge } = this.dependencies;
    const chapterDefaults: ChapterNarrationDefaults = await narrationResolver.readChapterDefaults(
      paths,
      scene.order,
    );
    const thread: SceneThreadContext = await narrationResolver.resolveThread(
      paths,
      scene,
      project,
      chapterDefaults.thread,
    );
    const narration: NarrationDirective | undefined = await narrationResolver.resolveNarration(
      paths,
      scene,
      project,
      chapterDefaults,
    );
    const sceneBreakJoiner: string | undefined = resolveSceneBreakJoiner(
      configBridge.getDraftSceneBreakSeparator(),
    );
    const staleWarnings: readonly (string | undefined)[] = await this.auditThreadMemory(
      thread.threadPaths,
      project,
      sceneBreakJoiner,
      scene.order,
    );
    const chronology: SceneChronologyReading = await this.dependencies.chronologyTeller.tell(
      paths.workspaceRoot,
      scene.stem,
      focalOf(narration),
    );

    return { thread, narration, sceneBreakJoiner, staleWarnings, chronology };
  }

  private async auditThreadMemory(
    threadPaths: ProjectPaths,
    project: GenerationProject,
    sceneBreakJoiner: string | undefined,
    beforeSceneOrder: number,
  ): Promise<readonly (string | undefined)[]> {
    const {
      fileSystem,
      scenes,
      storyLedger,
      sceneInputHasher,
      chapterOutlines,
      chapterSummaryLedger,
      project: projectRepository,
      drafts,
    } = this.dependencies;
    const memoryAuditor: StoryMemoryAuditor = new StoryMemoryAuditor({
      scenes,
      storyLedger,
      sceneInputHasher,
      paths: threadPaths,
      format: project.format,
      sceneBreakJoiner,
      beforeSceneOrder,
    });
    const memoryAudit: StoryMemoryAudit = await memoryAuditor.audit();
    await memoryAuditor.markStale(memoryAudit);

    const chapterAuditor: ChapterMemoryAuditor = new ChapterMemoryAuditor({
      fileSystem,
      chapterOutlines,
      chapterSummaryLedger,
      project: projectRepository,
      drafts,
      paths: threadPaths,
    });
    const chapterAudit: ChapterMemoryAudit = await chapterAuditor.audit();
    await chapterAuditor.markStale(chapterAudit);

    return [memoryAudit.staleWarning, chapterAudit.staleWarning];
  }

  private async unconfirmedEntries(
    workspaceRoot: StoryUri,
    scene: SceneFile,
    thread: SceneThreadContext,
    request: SceneGenerationInputsRequest,
  ): Promise<readonly StoryStateEntry[]> {
    const { confirmations } = this.dependencies;
    if (request.allowUnconfirmed !== true || confirmations === undefined || !(await confirmations.isConfirming(workspaceRoot))) {
      return [];
    }
    return await confirmations.unconfirmedEntries(workspaceRoot, scene.order, thread.threadPaths.threadId);
  }

  private async loadSceneNarrative(
    thread: SceneThreadContext,
    narration: NarrationDirective | undefined,
    context: SceneContext,
    extraEntries: readonly StoryStateEntry[],
  ): Promise<NarrativeContext> {
    return await this.dependencies.sceneContext.buildNarrative(
      sceneContextPaths(thread.threadPaths),
      context,
      {
        ...(extraEntries.length === 0 ? {} : { extraEntries }),
        previousSceneOrder: thread.previousSceneOrder,
        focalFilter: {
          ...(narration?.knowledge === 'witnessed' && narration.focal
            ? { focal: narration.focal }
            : {}),
          ...(narration?.knowledge === 'omniscient'
            ? {}
            : { witnessedByAll: context.characters.map((character) => character.id) }),
        },
      },
    );
  }
}

function assembleSceneContextBundle(
  scene: SceneFile,
  context: SceneContext,
  project: GenerationProject,
  setup: SceneThreadSetup,
  narrativeContext: NarrativeContext,
): SceneContextBundleResult {
  const { thread, narration, sceneBreakJoiner, staleWarnings } = setup;
  const chronology: ChronologyTelling | undefined = tellingOf(setup.chronology);
  const inputHash: string = computeBundleInputHash(scene, context, project, narrativeContext, {
    sceneBreakJoiner,
    chronology,
  });

  return {
    ok: true,
    scene,
    context,
    previousContext: narrativeContext.prompt,
    canonFactLines: formatBibleFactLines(context, narrativeContext.bibleFacts),
    characterKnowledge: narrativeContext.characterKnowledge,
    characterRelations: narrativeContext.characterRelations,
    sceneBreakJoiner,
    chronology,
    inputHash,
    warnings: collectBundleWarnings([...staleWarnings, warningOf(setup.chronology)], scene, context),
    threadPaths: thread.threadPaths,
    threadId: thread.threadId,
    narration,
  };
}

function withDerivedGrounding(
  scene: SceneFile,
  background: SceneContext['background'],
): SceneFile {
  return {
    ...scene,
    frontmatter: { ...scene.frontmatter, grounding: deriveSceneGrounding(scene, background) },
  };
}

function computeBundleInputHash(
  scene: SceneFile,
  context: SceneContext,
  project: GenerationProject,
  narrativeContext: NarrativeContext,
  extras: { readonly sceneBreakJoiner: string | undefined; readonly chronology: ChronologyTelling | undefined },
): string {
  const chronology: ChronologyHashInput | undefined = chronologyHashInput(extras.chronology);
  return computeSceneInputHash({
    sceneBody: context.scene.body,
    characters: context.characters,
    background: context.background,
    format: project.format,
    bibleFacts: narrativeContext.bibleFacts,
    sceneBreakJoiner: extras.sceneBreakJoiner,
    grounding: scene.frontmatter.grounding,
    narration: sceneNarrationHashInput(scene),
    ...(chronology === undefined ? {} : { chronology }),
  });
}

function collectBundleWarnings(
  staleWarnings: readonly (string | undefined)[],
  scene: SceneFile,
  context: SceneContext,
): string[] {
  return [
    ...staleWarnings,
    ...findUnknownBeatCast(scene.card?.beats, context.characters).map(
      ({ beat, ref }) =>
        `비트 ${beat}의 출연 «${ref}»이(가) 이 씬의 인물 카드와 맞지 않아 그대로 프롬프트에 실렸습니다`,
    ),
  ].filter((warning): warning is string => warning !== undefined);
}
