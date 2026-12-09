import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { SceneStageId } from '#drafts/pipeline/sceneStageCatalog';

export interface ISceneStage {
  readonly id: SceneStageId;
  run(run: SceneGenerationRun): Promise<void>;
}
