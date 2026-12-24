import type { SceneGenerationRun } from '#drafts/pipeline/scene/sceneGenerationRun';
import type { SceneStageId } from '@storyboard/story-contracts';
import type { SceneWarning } from '@storyboard/story-model';

export interface ISceneStage {
  readonly id: SceneStageId;
  run(run: SceneGenerationRun, stageWarnings: SceneWarning[]): Promise<void>;
  runBesideNextStage?(run: SceneGenerationRun): Promise<void>;
}
