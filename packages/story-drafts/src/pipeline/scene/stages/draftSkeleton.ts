import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { ISceneStage } from '#drafts/pipeline/scene/sceneStage';
import { SkeletonDrafter } from '#drafts/pipeline/scene/skeletonDrafter';
import { assertNotCancelled } from '#drafts/pipeline/sceneGenerationStages';
import type { SceneStageId } from '#drafts/pipeline/sceneStageCatalog';

export class DraftSkeletonStage implements ISceneStage {
  public readonly id: SceneStageId = 'draftSkeleton';

  public async run(run: SceneGenerationRun): Promise<void> {
    await new SkeletonDrafter(run).draft();
    assertNotCancelled(run.shouldCancel);
  }
}
