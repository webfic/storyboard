import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import { assertNotCancelled } from '#drafts/pipeline/sceneGenerationStages';
import type {
  IBackgroundMemoryStore,
} from '@storyboard/story-model';
import type {
  SceneStageId,
} from '@storyboard/story-contracts';
import type {
  Background,
  BackgroundCard,
} from '@storyboard/story-format';

export class DescribeBackgroundStage implements ISceneStage {
  public readonly id: SceneStageId = 'describeBackground';

  public async run(run: SceneGenerationRun): Promise<void> {
    if (run.context.background) {
      run.background = await this.describe(run, run.context.background);
    }
    assertNotCancelled(run.shouldCancel);
  }

  private async describe(run: SceneGenerationRun, card: BackgroundCard): Promise<Background> {
    const store: IBackgroundMemoryStore | undefined = run.input.backgroundStore;
    const recentExcerpt: string | undefined = run.input.backgroundRecentExcerpt;
    const cached: string | undefined =
      recentExcerpt === undefined ? await store?.load(card) : undefined;
    let atmosphere: string | undefined = cached;
    if (atmosphere === undefined) {
      atmosphere = await run.aiService.describeBackground(
        card,
        { attribution: { primary: { kind: 'background', id: card.id } } },
        recentExcerpt,
      );

      if (recentExcerpt === undefined) {
        await store?.save(card, atmosphere);
      }
    }

    if (atmosphere.length === 0) {
      return card;
    }

    const description: string[] = [...(card.description ?? []), atmosphere];
    return { ...card, description };
  }
}
