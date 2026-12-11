import type { StoryUri } from '#model/format/storyUri';

export interface ICardFactReader {
  readFactLines(workspaceRoot: StoryUri): Promise<string[]>;
}
