import type { NovelStageName } from '@storyboard/story-contracts';
import type { NovelPipelineResult } from '#app/novel/novelPipelineContract';
import type { NovelRun } from '#app/novel/novelRun';

export interface INovelStage {
  readonly id: NovelStageName;
  run(run: NovelRun): Promise<NovelPipelineResult | undefined>;
}
