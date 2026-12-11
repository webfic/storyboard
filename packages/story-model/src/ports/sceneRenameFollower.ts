import type { StoryUri, SceneRename } from '@storyboard/story-format';

export interface ISceneRenameFollower {
  followSceneRename(workspaceRoot: StoryUri, rename: SceneRename): Promise<void>;
}
