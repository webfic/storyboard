import type { DraftConfirmations } from '#app/drafts/draftConfirmations';
import type { AiGateway } from '@storyboard/story-ai';
import type { IFileSystem, IStoryboardLogger } from '@storyboard/story-host';
import type { SceneStores } from '#app/composition/sceneStores';
import {
  getStoryboardProjectPaths,
  type IChapterDraftSource,
  type IChapterOutlineStore,
  type IChapterSummaryLedger,
  type IChapterSummaryRepository,
  type IProjectRepository,
  type ISceneBreakFormat,
  type ISceneRepository,
  sceneContextPaths,
  type StoryboardProjectPaths,
} from '@storyboard/story-model';
import type {
  SceneContext,
  SceneFile,
  StoryboardProject,
  StoryUri,
} from '@storyboard/story-format';
import type { StoryLedger } from '@storyboard/story-memory';
import type { SceneContextReader } from '#app/memory/sceneContextReader';
import type { SceneInputHasher } from '#app/memory/sceneInputHasher';
import type { MemoryStores } from '#app/composition/memoryStores';
import { ChapterMemoryAuditor, type ChapterMemoryAudit } from '#app/memory/chapterMemoryAuditor';
import { ChapterSummaryRefresher } from '#app/memory/chapterSummaryRefresher';
import { StoryMemoryAuditor, type StoryMemoryAudit } from '#app/memory/storyMemoryAuditor';
import { DraftRecordResealer } from '#app/memory/draftRecordResealer';
import {
  type SummarizeChaptersRequest,
  type SummarizeChaptersResult,
  SummarizeChaptersUseCase,
} from '#app/memory/summarizeChaptersUseCase';

export interface MemoryManagerDependencies {
  readonly stores: MemoryStores;
  readonly fileSystem: IFileSystem;
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly scenes: SceneStores;
  readonly project: IProjectRepository;
  readonly chapterSummaries: IChapterSummaryRepository;
  readonly chapterDrafts: IChapterDraftSource;
  readonly sceneBreakFormat: ISceneBreakFormat;
  readonly confirmations: DraftConfirmations;
}

export interface MemoryManagerParts {
  readonly fileSystem: IFileSystem;
  readonly scenes: ISceneRepository;
  readonly chapterOutlines: IChapterOutlineStore;
  readonly project: IProjectRepository;
  readonly storyLedger: StoryLedger;
  readonly sceneInputHasher: SceneInputHasher;
  readonly sceneContext: SceneContextReader;
  readonly chapterSummaryLedger: IChapterSummaryLedger;
  readonly chapterDrafts: IChapterDraftSource;
  readonly sceneBreakFormat: ISceneBreakFormat;
  readonly summarizeChaptersUseCase: SummarizeChaptersUseCase;
  readonly chapterSummaryRefresher: ChapterSummaryRefresher;
  readonly draftRecordResealer: DraftRecordResealer;
}

export interface StoryStateReseal {
  readonly sceneOrders: readonly number[];
  readonly draftStems: readonly string[];
}

const nothingSealedWhileTheProjectIsUnreadable: readonly number[] = [];

export class MemoryManager {
  private readonly deps: MemoryManagerParts;

  public constructor(dependencies: MemoryManagerDependencies) {
    this.deps = this.buildParts(dependencies);
  }

  public get summarizer(): SummarizeChaptersUseCase {
    return this.deps.summarizeChaptersUseCase;
  }

  public get summaryRefresher(): ChapterSummaryRefresher {
    return this.deps.chapterSummaryRefresher;
  }

  public readSceneContext(workspaceRoot: StoryUri, scene: SceneFile): Promise<SceneContext> {
    return this.deps.sceneContext.build(
      sceneContextPaths(getStoryboardProjectPaths(workspaceRoot)),
      scene,
    );
  }

  public async auditStoryState(workspaceRoot: StoryUri): Promise<StoryMemoryAudit> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);

    return await this.createStoryMemoryAuditor(paths, await this.readProject(paths)).audit();
  }

  public async sealStoryState(workspaceRoot: StoryUri): Promise<readonly number[]> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const project: StoryboardProject | undefined = await this.readProject(paths).catch(
      () => undefined,
    );

    return project === undefined
      ? nothingSealedWhileTheProjectIsUnreadable
      : await this.createStoryMemoryAuditor(paths, project).seal();
  }

  public async resealStoryState(
    workspaceRoot: StoryUri,
    sceneOrders?: readonly number[],
  ): Promise<StoryStateReseal> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const project: StoryboardProject = await this.readProject(paths);
    const resealedOrders: readonly number[] = await this.createStoryMemoryAuditor(paths, project).reseal(sceneOrders);
    const draftStems: readonly string[] = await this.deps.draftRecordResealer.reseal({
      paths,
      format: project.format,
      sceneBreakJoiner: this.deps.sceneBreakFormat.readJoiner(),
      ...(sceneOrders === undefined ? {} : { sceneOrders }),
    });

    return { sceneOrders: resealedOrders, draftStems };
  }

  public auditChapterMemory(workspaceRoot: StoryUri): Promise<ChapterMemoryAudit> {
    return new ChapterMemoryAuditor({
      fileSystem: this.deps.fileSystem,
      chapterOutlines: this.deps.chapterOutlines,
      chapterSummaryLedger: this.deps.chapterSummaryLedger,
      project: this.deps.project,
      drafts: this.deps.chapterDrafts,
      paths: getStoryboardProjectPaths(workspaceRoot),
    }).audit();
  }

  public listMissingChapterSummaries(
    workspaceRoot: StoryUri,
    beforeSceneOrder?: number,
  ): Promise<string[]> {
    return this.deps.chapterSummaryRefresher.listMissing(workspaceRoot, beforeSceneOrder);
  }

  public summarizeChapters(request: SummarizeChaptersRequest): Promise<SummarizeChaptersResult> {
    return this.deps.summarizeChaptersUseCase.execute(request);
  }

  private readProject(paths: StoryboardProjectPaths): Promise<StoryboardProject> {
    return this.deps.project.read(paths.projectJson);
  }

  private createStoryMemoryAuditor(
    paths: StoryboardProjectPaths,
    project: StoryboardProject,
  ): StoryMemoryAuditor {
    return new StoryMemoryAuditor({
      scenes: this.deps.scenes,
      storyLedger: this.deps.storyLedger,
      sceneInputHasher: this.deps.sceneInputHasher,
      paths,
      format: project.format,
      sceneBreakJoiner: this.deps.sceneBreakFormat.readJoiner(),
    });
  }

  private buildParts(dependencies: MemoryManagerDependencies): MemoryManagerParts {
    const { stores, fileSystem, logger, aiGateway, scenes, chapterSummaries } = dependencies;
    const summarizeChaptersUseCase: SummarizeChaptersUseCase = new SummarizeChaptersUseCase({
      logger,
      aiGateway,
      chapterSummaries,
      confirmations: dependencies.confirmations,
    });

    return {
      fileSystem,
      scenes: scenes.bundles,
      chapterOutlines: scenes.chapters,
      project: dependencies.project,
      storyLedger: stores.storyLedger,
      sceneInputHasher: stores.sceneInputHasher,
      sceneContext: stores.sceneContext,
      chapterSummaryLedger: stores.summaries,
      chapterDrafts: dependencies.chapterDrafts,
      sceneBreakFormat: dependencies.sceneBreakFormat,
      summarizeChaptersUseCase,
      chapterSummaryRefresher: new ChapterSummaryRefresher({
        chapterSummaries,
        summarizer: summarizeChaptersUseCase,
        confirmations: dependencies.confirmations,
      }),
      draftRecordResealer: new DraftRecordResealer({
        fileSystem,
        scenes: scenes.bundles,
        draftInputRecord: stores.draftInputRecord,
        sceneInputHasher: stores.sceneInputHasher,
      }),
    };
  }
}
