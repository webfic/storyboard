import type { StoryUri } from '@storyboard/story-format';
import type { SceneListItem } from '@storyboard/story-contracts';

export interface ISceneSidebarRepository {
  list(workspaceRoot: StoryUri): Promise<SceneListItem[]>;
}
