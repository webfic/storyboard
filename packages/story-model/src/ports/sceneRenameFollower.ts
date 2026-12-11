import type { StoryUri } from '#model/format/storyUri';
import type { SceneRename } from '#model/format/sceneReferenceRewriter';

export interface ISceneRenameFollower {
  followSceneRename(workspaceRoot: StoryUri, rename: SceneRename): Promise<void>;
}
