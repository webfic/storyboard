import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import { SkeletonDrafter } from '#drafts/pipeline/scene/skeletonDrafter';
import { assertNotCancelled } from '#drafts/pipeline/sceneGenerationStages';
import type { SceneStageId } from '@storyboard/story-contracts';
import type { SceneWarning } from '@storyboard/story-model';

export class DraftSkeletonStage implements ISceneStage {
  public readonly id: SceneStageId = 'draftSkeleton';

  public async run(run: SceneGenerationRun, stageWarnings: SceneWarning[]): Promise<void> {
    await new SkeletonDrafter(run).draft(stageWarnings);
    assertNotCancelled(run.shouldCancel);
  }

  public async runBesideNextStage(run: SceneGenerationRun): Promise<void> {
    await new SkeletonDrafter(run).recordSkeletonFacts();
    assertNotCancelled(run.shouldCancel);
  }
}
