import type { NovelStageName } from '@storyboard/story-model';
import type { NovelPipelineResult } from '#novel/ports/novelPipelineContract';
import type { NovelRun } from '#novel/useCases/novelRun';

export interface INovelStage {
  readonly id: NovelStageName;
  run(run: NovelRun): Promise<NovelPipelineResult | undefined>;
}
