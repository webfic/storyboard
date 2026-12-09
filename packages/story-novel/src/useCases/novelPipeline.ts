import { extractErrorMessage } from '@storyboard/story-model';
import type { NovelStageName } from '@storyboard/story-model';
import { NovelRun } from '#novel/useCases/novelRun';
import type { INovelStage } from '#novel/stages/novelStage';
import { resolveNovelPipelinePlan } from '#novel/rules/novelStageCatalog';
import type {
  NovelPipelineDependencies,
  NovelPipelineResult,
  NovelPipelineRunOptions,
} from '#novel/ports/novelPipelineContract';
import { AssembleStage } from '#novel/stages/assemble';
import { ChaptersStage } from '#novel/stages/chapters';
import { CharactersStage } from '#novel/stages/characters';
import { OutlineStage } from '#novel/stages/outline';
import { ReviewStage } from '#novel/stages/review';
import { ReviseFromReviewStage } from '#novel/stages/reviseFromReview';
import { SeedsStage } from '#novel/stages/seeds';
import { SummariesStage } from '#novel/stages/summaries';

export type {
  INovelReviewRepository,
  INovelRunStateRepository,
  NovelReviewSource,
} from '#novel/ports/novelPipelinePorts';
export type {
  NovelApprovalKind,
  NovelPipelineOutcome,
  NovelPipelineResult,
  NovelPipelineRunOptions,
} from '#novel/ports/novelPipelineContract';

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
