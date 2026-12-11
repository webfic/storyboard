import type { StoryUri, StoryWorkspaceFolder } from '@storyboard/story-format';

export interface IWorkspaceLocator {
  folders(): readonly StoryWorkspaceFolder[];
  folderFor(uri: StoryUri): StoryWorkspaceFolder | undefined;
}
