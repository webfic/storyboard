import type { DraftConfirmations } from '#app/drafts/draftConfirmations';
import type {
  ChapterSummary,
  IChapterSummaryRepository,
  ManuscriptAssemblySource,
} from '@storyboard/story-model';
import {
  assembleManuscript,
  flattenChapterPlan,
  type AssembledManuscript,
  type FlatChapterScene,
  type StoryUri,
} from '@storyboard/story-format';

import type { SummarizeChaptersUseCase } from '#app/memory/summarizeChaptersUseCase';

export interface ChapterSummaryRefresherDependencies {
  readonly chapterSummaries: IChapterSummaryRepository;
  readonly summarizer: SummarizeChaptersUseCase;
  readonly confirmations?: Pick<DraftConfirmations, 'openOrders'>;
}

function sceneOrdersByChapter(source: ManuscriptAssemblySource): Map<string, number[]> {
  const orders: Map<string, number[]> = new Map();
  flattenChapterPlan(source.plan).forEach((scene: FlatChapterScene, index: number) => {
    orders.set(scene.chapterTitle, [...(orders.get(scene.chapterTitle) ?? []), index + 1]);
  });
  return orders;
}

export class ChapterSummaryRefresher {
  public constructor(private readonly dependencies: ChapterSummaryRefresherDependencies) {}

  public async listMissing(workspaceRoot: StoryUri, beforeSceneOrder?: number): Promise<string[]> {
    const { chapterSummaries } = this.dependencies;
    if (!(await chapterSummaries.hasChapterPlan(workspaceRoot))) {
      return [];
    }

    const source: ManuscriptAssemblySource = await chapterSummaries.loadAssemblySource(workspaceRoot);
    const summarized: ReadonlySet<string> = new Set(
      (await chapterSummaries.readChapterSummaries(workspaceRoot)).map(
        (summary: ChapterSummary) => summary.chapterTitle,
      ),
    );

    return [...sceneOrdersByChapter(source)].flatMap(([chapterTitle, orders]): string[] => {
      const isWritten: boolean = orders.every((order) => source.draftsByOrder.has(order));
      const isBefore: boolean =
        beforeSceneOrder === undefined || orders.every((order) => order < beforeSceneOrder);
      return !summarized.has(chapterTitle) && isWritten && isBefore ? [chapterTitle] : [];
    });
  }

  public async refreshBefore(workspaceRoot: StoryUri, sceneOrder: number): Promise<number> {
    const listed: readonly string[] = await this.listMissing(workspaceRoot, sceneOrder);
    if (listed.length === 0) {
      return 0;
    }

    const source: ManuscriptAssemblySource =
      await this.dependencies.chapterSummaries.loadAssemblySource(workspaceRoot);
    const held: ReadonlySet<number> = (await this.dependencies.confirmations?.openOrders(workspaceRoot)) ?? new Set<number>();
    const ordersByChapter: Map<string, number[]> = sceneOrdersByChapter(source);
    const missing: readonly string[] = listed.filter(
      (chapterTitle) => !(ordersByChapter.get(chapterTitle) ?? []).some((order) => held.has(order)),
    );
    const manuscript: AssembledManuscript = assembleManuscript({
      draftsByOrder: source.draftsByOrder,
      plan: source.plan,
      projectName: source.projectName,
    });
    const { summarizer } = this.dependencies;

    for (const chapterTitle of missing) {
      const chapterIndex: number = manuscript.chapters.findIndex(
        (chapter) => chapter.chapterTitle === chapterTitle,
      );
      if (chapterIndex >= 0) {
        await summarizer.execute({ workspaceRoot, chapterIndex });
      }
    }

    return missing.length;
  }
}
