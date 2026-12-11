import type { NovelStageName } from '@storyboard/story-contracts';
import type { ChapterPlan } from '@storyboard/story-format';
import type { INovelStage } from '#app/novel/novelStage';
import type { NovelPipelineResult } from '#app/novel/novelPipelineContract';
import type { NovelRun } from '#app/novel/novelRun';
import { PlanCastCardWriter, type PlanCastCardReport } from '#app/planning/planCastCardWriter';

export class CharactersStage implements INovelStage {
  public readonly id: NovelStageName = 'characters';

  public async run(run: NovelRun): Promise<NovelPipelineResult | undefined> {
    const { options } = run;
    const plan: ChapterPlan = await run.chapterPlan();

    await run.runStageOnce('characters', '인물 카드 확인 중…', async () => {
      const report: PlanCastCardReport = await this.writeMissingCards(run, plan);

      if (report.writtenCount > 0) {
        options.onProgress('characters', `인물 카드 ${report.writtenCount}장을 만들었습니다.`);
      }
      if (report.missingIds.length > 0) {
        options.onProgress(
          'characters',
          `모델이 카드를 돌려주지 않은 인물이 있습니다: ${report.missingIds.join(', ')}. 카드를 직접 만들어 주세요.`,
        );
      }
      if (report.unusableIds.length > 0) {
        options.onProgress(
          'characters',
          `카드 이름이 될 수 없는 인물 id 라 카드를 만들지 않았습니다: ${report.unusableIds.join(', ')}. outline/chapters.yaml 의 id 를 영소문자로 고쳐 주세요.`,
        );
      }
    });

    return await run.checkpoint();
  }

  private async writeMissingCards(run: NovelRun, plan: ChapterPlan): Promise<PlanCastCardReport> {
    return await new PlanCastCardWriter({
      novelOutline: run.services.novelOutline,
      cardWriter: run.services.cardWriter,
    }).writeMissingCards({
      workspaceRoot: run.options.workspaceUri,
      project: run.options.project,
      plan,
      aiService: run.newAiService(),
    });
  }
}
