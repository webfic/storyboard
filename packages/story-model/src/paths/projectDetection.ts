import { getStoryboardProjectPaths } from '#model/paths/projectPaths';
import type { StoryUri } from '#model/paths/storyUri';

export type UriExists = (uri: StoryUri) => Promise<boolean>;

export async function hasStoryboardProjectAt(
  workspaceRoot: StoryUri,
  exists: UriExists,
): Promise<boolean> {
  return exists(getStoryboardProjectPaths(workspaceRoot).projectJson);
}
