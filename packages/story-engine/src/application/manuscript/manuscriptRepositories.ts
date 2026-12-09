import type { IStoryboardLogger } from '@storyboard/story-host';
import type {
  AssembledManuscript,
  ChapterSummary,
  StoryUri,
} from '@storyboard/story-model';
import type { ManuscriptAssemblySource } from '@storyboard/story-memory';

export interface IManuscriptAssemblyRepository {
  hasChapterPlan(workspaceRoot: StoryUri): Promise<boolean>;
  loadAssemblySource(
    workspaceRoot: StoryUri,
    logger: Pick<IStoryboardLogger, 'warn'>,
  ): Promise<ManuscriptAssemblySource>;
  saveAssembly(
    workspaceRoot: StoryUri,
    manuscript: AssembledManuscript,
    foreshadowingMarkdown: string,
  ): Promise<StoryUri>;
}

export type ManuscriptExportSource = {
  readonly markdown: string;
  readonly projectName: string;
};

export interface IManuscriptExportRepository {
  hasManuscriptVolume(workspaceRoot: StoryUri): Promise<boolean>;
  loadVolume(workspaceRoot: StoryUri): Promise<ManuscriptExportSource>;
  saveExport(targetUri: StoryUri, content: string): Promise<void>;
}

export type ManuscriptReviewSource = {
  readonly source: ManuscriptAssemblySource;
  readonly styleConstraints: readonly string[];
  readonly qualityCriteria: readonly string[];
  readonly canonFactLines: readonly string[];
  readonly chapterSummaries: readonly ChapterSummary[];
};

export interface IManuscriptReviewRepository {
  hasChapterPlan(workspaceRoot: StoryUri): Promise<boolean>;
  loadReviewSource(
    workspaceRoot: StoryUri,
    logger: Pick<IStoryboardLogger, 'warn'>,
  ): Promise<ManuscriptReviewSource>;
  saveReview(workspaceRoot: StoryUri, markdown: string): Promise<StoryUri>;
}

