import type { StoryUri } from '#model/format/storyUri';
import type { SceneListItem } from '#model/records/sceneList';

export interface ISceneSidebarRepository {
  list(workspaceRoot: StoryUri): Promise<SceneListItem[]>;
}
