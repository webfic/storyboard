import { extractErrorMessage } from '@storyboard/story-format';
import type { NovelStageName } from '@storyboard/story-contracts';
import { NovelRun } from '#app/novel/novelRun';
import type { INovelStage } from '#app/novel/novelStage';
import { resolveNovelPipelinePlan } from '#app/novel/novelStageCatalog';
import type {
  NovelPipelineDependencies,
  NovelPipelineResult,
  NovelPipelineRunOptions,
} from '#app/novel/novelPipelineContract';
import { AssembleStage } from '#app/novel/assemble';
import { ChaptersStage } from '#app/novel/chapters';
import { CharactersStage } from '#app/novel/characters';
import { OutlineStage } from '#app/novel/outline';
import { ReviewStage } from '#app/novel/review';
import { ReviseFromReviewStage } from '#app/novel/reviseFromReview';
import { SeedsStage } from '#app/novel/seeds';
import { SummariesStage } from '#app/novel/summaries';

export type {
  INovelReviewRepository,
  INovelRunStateRepository,
  NovelReviewSource,
} from '@storyboard/story-novel';
export type {
  NovelApprovalKind,
  NovelPipelineOutcome,
  NovelPipelineResult,
  NovelPipelineRunOptions,
} from '#app/novel/novelPipelineContract';

export const novelStages: Readonly<Record<NovelStageName, INovelStage>> = {
  outline: new OutlineStage(),
  characters: new CharactersStage(),
  seeds: new SeedsStage(),
  chapters: new ChaptersStage(),
  assemble: new AssembleStage(),
  review: new ReviewStage(),
  'revise-from-review': new ReviseFromReviewStage(),
  summaries: new SummariesStage(),
};

export class NovelPipeline {
  public constructor(private readonly dependencies: NovelPipelineDependencies) {}

  public async run(options: NovelPipelineRunOptions): Promise<NovelPipelineResult> {
    const run: NovelRun = new NovelRun(this.dependencies, options);

    try {
      await run.persist({ status: 'running' });

      for (const id of options.stages ?? resolveNovelPipelinePlan()) {
        const stop: NovelPipelineResult | undefined = await novelStages[id].run(run);
        if (stop) {
          return stop;
        }
      }

      await run.persist({ status: 'done' });
      return { outcome: 'completed', message: '장편 생성을 완료했습니다.' };
    } catch (error) {
      this.dependencies.logger.error('Novel pipeline failed', error);
      const message: string = extractErrorMessage(error);
      await run.persist({ status: 'failed', lastError: message }).catch(() => undefined);
      return { outcome: 'failed', message };
    }
  }
}
