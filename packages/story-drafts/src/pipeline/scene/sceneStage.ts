import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { SceneStageId } from '@storyboard/story-contracts';

export interface ISceneStage {
  readonly id: SceneStageId;
  run(run: SceneGenerationRun): Promise<void>;
}
