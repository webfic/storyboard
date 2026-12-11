import type { StoryboardProjectPaths } from '#model/paths/projectPaths';
import type { ManuscriptDraftEntry } from '#model/format/manuscriptAssembly';

export interface IChapterDraftSource {
  collectByOrder(
    paths: StoryboardProjectPaths,
    logger: { warn(message: string): void },
  ): Promise<ReadonlyMap<number, ManuscriptDraftEntry>>;
}
