import type { StoryUri } from '@storyboard/story-format';

export interface ICardFactReader {
  readFactLines(workspaceRoot: StoryUri): Promise<string[]>;
}
