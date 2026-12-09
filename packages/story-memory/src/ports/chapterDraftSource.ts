import type { IStoryboardLogger } from '@storyboard/story-host';
import type { ManuscriptDraftEntry, StoryboardProjectPaths } from '@storyboard/story-model';

export interface IChapterDraftSource {
  collectByOrder(
    paths: StoryboardProjectPaths,
    logger: Pick<IStoryboardLogger, 'warn'>,
  ): Promise<ReadonlyMap<number, ManuscriptDraftEntry>>;
}
