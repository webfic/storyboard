import type { ManuscriptDraftEntry, StoryboardProjectPaths } from '@storyboard/story-model';

export interface IChapterDraftSource {
  collectByOrder(
    paths: StoryboardProjectPaths,
    logger: { warn(message: string): void },
  ): Promise<ReadonlyMap<number, ManuscriptDraftEntry>>;
}
