import type { ISceneBreakFormat } from '@storyboard/story-memory';
import type { ConfigBridge } from '@storyboard/story-settings';
import { resolveSceneBreakJoiner } from '#engine/pipeline/sceneGenerationPolicies';

export interface SceneBreakFormatDependencies {
  readonly configBridge: Pick<ConfigBridge, 'getDraftSceneBreakSeparator'>;
}

export class SceneBreakFormat implements ISceneBreakFormat {
  public constructor(private readonly dependencies: SceneBreakFormatDependencies) {}

  public readJoiner(): string | undefined {
    return resolveSceneBreakJoiner(this.dependencies.configBridge.getDraftSceneBreakSeparator());
  }
}
