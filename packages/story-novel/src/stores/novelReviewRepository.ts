import {
  getStoryboardProjectPaths,
  type ChapterSummary,
  type StoryboardProjectPaths,
  type IChapterSummaryLedger,
  type IChapterDraftSource,
  type ICardFactReader,
} from '@storyboard/story-model';
import {
  joinStoryPath,
  type StoryUri,
  mainThreadId,
  type ManuscriptDraftEntry,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';
import type { INovelReviewRepository, NovelReviewSource } from '#novel/ports/novelPipelinePorts';
export class NovelReviewRepository implements INovelReviewRepository {
  public constructor(
    private readonly fileSystem: IFileSystem,
    private readonly facts: ICardFactReader,
    private readonly summaries: IChapterSummaryLedger,
    private readonly drafts: IChapterDraftSource,
  ) {}

  public async loadReviewSource(workspaceRoot: StoryUri): Promise<NovelReviewSource> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    const draftsByOrder: ReadonlyMap<number, ManuscriptDraftEntry> =
      await this.drafts.collectByOrder(paths, { warn: (): void => undefined });
    const canonFactLines: string[] = await this.facts.readFactLines(workspaceRoot);
    const chapterSummaries: ChapterSummary[] = await this.summaries.read(
      workspaceRoot,
      mainThreadId,
    );

    return { draftsByOrder, canonFactLines, chapterSummaries };
  }

  public async saveReview(workspaceRoot: StoryUri, markdown: string): Promise<void> {
    const paths: StoryboardProjectPaths = getStoryboardProjectPaths(workspaceRoot);
    await this.fileSystem.createDirectory(paths.manuscriptDirectory);
    await this.fileSystem.writeFile(
      joinStoryPath(paths.manuscriptDirectory, 'REVIEW.md'),
      new TextEncoder().encode(markdown),
    );
  }


}
