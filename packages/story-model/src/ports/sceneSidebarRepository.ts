import type { StoryUri } from '@storyboard/story-format';
import type { SceneListItem } from '#model/records/sceneList';

export interface ISceneSidebarRepository {
  list(workspaceRoot: StoryUri): Promise<SceneListItem[]>;
}
