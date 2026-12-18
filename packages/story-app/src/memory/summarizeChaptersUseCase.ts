import type { DraftConfirmations } from '#app/drafts/draftConfirmations';
import type { AiGateway } from '@storyboard/story-ai';
import type { IStoryboardLogger } from '@storyboard/story-host';
import type {
  IChapterSummaryRepository,
  ManuscriptAssemblySource,
} from '@storyboard/story-model';
import type {
  AiProviderId,
} from '@storyboard/story-contracts';
import {
  type AssembledChapter,
  type AssembledManuscript,
  type FlatChapterScene,
  type StoryUri,
  assembleManuscript,
  flattenChapterPlan,
} from '@storyboard/story-format';
import { runUseCase, type IUseCase } from '@storyboard/story-model';
import {
  auditChapterSummaries,
  buildChapterSummariesMarkdown,
  mergeChapterSummary,
  type ChapterSummary,
  computeDraftBodyHash,
} from '@storyboard/story-model';
import type { StoryboardAiService } from '@storyboard/story-ai';

export interface SummarizeChaptersUseCaseDependencies {
  readonly logger: IStoryboardLogger;
  readonly aiGateway: AiGateway;
  readonly chapterSummaries: IChapterSummaryRepository;
  readonly confirmations?: Pick<DraftConfirmations, 'droppedTexts'>;
}

function chapterOrders(source: ManuscriptAssemblySource, chapterTitle: string): ReadonlySet<number> {
  return new Set(
    flattenChapterPlan(source.plan).flatMap((scene: FlatChapterScene, index: number) =>
      scene.chapterTitle === chapterTitle ? [index + 1] : [],
    ),
  );
}

export type SummarizeChaptersOptions = {
  readonly chapterIndex?: number;
  readonly onProgress?: (current: number, total: number) => void;
  readonly shouldCancel?: () => boolean;
};

export type SummarizeChaptersResult =
  | { readonly kind: 'cancelled'; readonly ok: false }
  | { readonly kind: 'missing_drafts'; readonly ok: false }
  | { readonly kind: 'missing_outline'; readonly ok: false }
  | { readonly kind: 'failed'; readonly message: string; readonly ok: false }
  | {
      readonly kind: 'summarized';
      readonly ok: true;
      readonly summaryCount: number;
      readonly markdown: string;
    };

export type SummarizeChaptersRequest = SummarizeChaptersOptions & {
  readonly workspaceRoot: StoryUri;
};

export class SummarizeChaptersUseCase implements IUseCase<
  SummarizeChaptersRequest,
  SummarizeChaptersResult
> {
  public constructor(private readonly dependencies: SummarizeChaptersUseCaseDependencies) {}

  public async execute(request: SummarizeChaptersRequest): Promise<SummarizeChaptersResult> {
    const { workspaceRoot, ...options } = request;

    return await runUseCase<SummarizeChaptersResult>(
      this.dependencies.logger,
      'Summarize chapters failed',
      async () => await this.summarizeChapters(workspaceRoot, options),
    );
  }

  private async summarizeChapters(
    workspaceRoot: StoryUri,
    options: SummarizeChaptersOptions,
  ): Promise<SummarizeChaptersResult> {
    if (!(await this.dependencies.chapterSummaries.hasChapterPlan(workspaceRoot))) {
      return { kind: 'missing_outline', ok: false };
    }

    const source: ManuscriptAssemblySource =
      await this.dependencies.chapterSummaries.loadAssemblySource(workspaceRoot);
    if (source.draftsByOrder.size === 0) {
      return { kind: 'missing_drafts', ok: false };
    }

    const manuscript: AssembledManuscript = assembleManuscript({
      draftsByOrder: source.draftsByOrder,
      plan: source.plan,
      projectName: source.projectName,
    });
    const targeted: AssembledChapter[] =
      options.chapterIndex === undefined
        ? manuscript.chapters
        : manuscript.chapters.slice(options.chapterIndex, options.chapterIndex + 1);

    if (targeted.length === 0) {
      return { kind: 'missing_drafts', ok: false };
    }

    const summaries: readonly ChapterSummary[] | undefined = await this.summarizeTargetedChapters(
      workspaceRoot,
      { manuscript, source },
      targeted,
      options,
    );
    if (summaries === undefined) {
      return { kind: 'cancelled', ok: false };
    }

    await this.dependencies.chapterSummaries.saveChapterSummaries(workspaceRoot, summaries);

    return {
      kind: 'summarized',
      ok: true,
      summaryCount: summaries.length,
      markdown: buildChapterSummariesMarkdown(source.projectName, summaries),
    };
  }

  private async summarizeTargetedChapters(
    workspaceRoot: StoryUri,
    { manuscript, source }: { readonly manuscript: AssembledManuscript; readonly source: ManuscriptAssemblySource },
    targeted: readonly AssembledChapter[],
    options: SummarizeChaptersOptions,
  ): Promise<readonly ChapterSummary[] | undefined> {
    const aiService: StoryboardAiService = this.dependencies.aiGateway.createService(workspaceRoot);
    const providerId: AiProviderId = this.dependencies.aiGateway.getTaskProvider('chapterSummary');
    let summaries: readonly ChapterSummary[] = await this.loadKeptSummaries(
      workspaceRoot,
      manuscript,
      options.chapterIndex,
    );

    for (const [index, chapter] of targeted.entries()) {
      if (options.shouldCancel?.()) {
        return undefined;
      }

      options.onProgress?.(index + 1, targeted.length);
      const leaveOut: readonly string[] =
        (await this.dependencies.confirmations?.droppedTexts(workspaceRoot, chapterOrders(source, chapter.chapterTitle))) ?? [];
      const summary: string = await aiService.summarizeChapter(
        { body: chapter.markdown, chapterTitle: chapter.chapterTitle, ...(leaveOut.length === 0 ? {} : { leaveOut }) },
        { providerId },
      );
      summaries = mergeChapterSummary(summaries, {
        chapterTitle: chapter.chapterTitle,
        summary,
        sourceHash: computeDraftBodyHash(chapter.markdown),
        isStale: false,
      });
    }

    return summaries;
  }

  private async loadKeptSummaries(
    workspaceRoot: StoryUri,
    manuscript: AssembledManuscript,
    chapterIndex: number | undefined,
  ): Promise<readonly ChapterSummary[]> {
    if (chapterIndex === undefined) {
      return [];
    }

    const sourceHashes: Map<string, string> = new Map(
      manuscript.chapters.map((chapter) => [
        chapter.chapterTitle,
        computeDraftBodyHash(chapter.markdown),
      ]),
    );
    return auditChapterSummaries(await this.readExisting(workspaceRoot), sourceHashes).summaries;
  }

  private async readExisting(workspaceRoot: StoryUri): Promise<ChapterSummary[]> {
    return await this.dependencies.chapterSummaries.readChapterSummaries(workspaceRoot);
  }
}
