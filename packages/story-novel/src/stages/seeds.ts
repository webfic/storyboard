import { buildSceneSeeds } from '@storyboard/story-model';
import type { ChapterPlan, GeneratedSceneSeed, NovelStageName } from '@storyboard/story-model';
import type { INovelStage } from '#novel/stages/novelStage';
import type { NovelPipelineResult } from '#novel/ports/novelPipelineContract';
import type { NovelRun } from '#novel/useCases/novelRun';

export class SeedsStage implements INovelStage {
  public readonly id: NovelStageName = 'seeds';

  public async run(run: NovelRun): Promise<NovelPipelineResult | undefined> {
    const plan: ChapterPlan = await run.chapterPlan();

    await run.runStageOnce('seeds', '씬 시드 생성 중…', async () => {
      const seeds: GeneratedSceneSeed[] = buildSceneSeeds(plan);
      await run.services.sceneSeeds.saveMissingSeeds(run.options.workspaceUri, seeds);
      await run.services.novelOutline.recordSeeded(run.options.workspaceUri, plan, seeds);
    });

    return await run.checkpoint();
  }
}
