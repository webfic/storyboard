import type { StoryUri } from '@storyboard/story-format';

export interface SceneStemChange {
  readonly sceneId: string;
  readonly fromStem: string;
  readonly toStem: string;
}

export interface ISceneRenumberer {
  placeAfter(
    workspaceRoot: StoryUri,
    sceneId: string,
    afterSceneId: string | undefined,
  ): Promise<readonly SceneStemChange[]>;
  withdraw(workspaceRoot: StoryUri, sceneId: string): Promise<void>;
  renumber(workspaceRoot: StoryUri): Promise<readonly SceneStemChange[]>;
  resume(workspaceRoot: StoryUri): Promise<boolean>;
}
