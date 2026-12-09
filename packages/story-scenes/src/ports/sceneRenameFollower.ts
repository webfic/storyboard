import type { SceneRename, StoryUri } from '@storyboard/story-model';

export interface ISceneRenameFollower {
  followSceneRename(workspaceRoot: StoryUri, rename: SceneRename): Promise<void>;
}
