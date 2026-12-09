import type { IFileSystem } from '@storyboard/story-host';
import type { IProjectRepository } from '@storyboard/story-planning';
import type { IChapterOutlineStore, ISceneRepository } from '@storyboard/story-scenes';
import {
  getStoryboardProjectPaths,
  sceneContextPaths,
  type NarrativeContext,
  type SceneContext,
  type SceneFile,
  type StoryboardProject,
  type StoryboardProjectPaths,
  type StoryUri,
} from '@storyboard/story-model';
import type { IChapterDraftSource } from '#memory/ports/chapterDraftSource';
import type { IChapterSummaryLedger } from '#memory/ports/memoryRepositories';
import type { ISceneBreakFormat } from '#memory/ports/sceneBreakFormat';
import type { SceneContextReader } from '#memory/stores/sceneContextReader';
import type { SceneInputHasher } from '#memory/stores/sceneInputHasher';
import type { StoryLedger } from '#memory/stores/storyLedger';
import {
  ChapterMemoryAuditor,
  type ChapterMemoryAudit,
} from '#memory/useCases/chapterMemoryAuditor';
import type { ChapterSummaryRefresher } from '#memory/useCases/chapterSummaryRefresher';
import { StoryMemoryAuditor, type StoryMemoryAudit } from '#memory/useCases/storyMemoryAuditor';
import type {
  SummarizeChaptersRequest,
  SummarizeChaptersResult,
  SummarizeChaptersUseCase,
} from '#memory/useCases/summarizeChaptersUseCase';

export interface MemoryManagerDependencies {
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
}

const nothingSealedWhileTheProjectIsUnreadable: readonly number[] = [];

export class MemoryManager {
  public constructor(private readonly deps: MemoryManagerDependencies) {}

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

  public readSceneNarrative(
    workspaceRoot: StoryUri,
    context: SceneContext,
  ): Promise<NarrativeContext> {
    return this.deps.sceneContext.buildNarrative(
      sceneContextPaths(getStoryboardProjectPaths(workspaceRoot)),
      context,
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
  ): Promise<readonly number[]> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);

    return await this.createStoryMemoryAuditor(paths, await this.readProject(paths)).reseal(
      sceneOrders,
    );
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
}
