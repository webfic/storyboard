import type {
  StoryboardProjectPaths,
} from '@storyboard/story-model';
import type {
  StoryUri,
  Draft,
  ManuscriptDraftEntry,
  SceneFile,
} from '@storyboard/story-format';
import type { IStoryboardLogger } from '@storyboard/story-host';

export interface IDraftRepository {
  write(uri: StoryUri, draft: Draft): Promise<void>;
  collectByOrder(
    paths: StoryboardProjectPaths,
    logger: Pick<IStoryboardLogger, 'warn'>,
  ): Promise<Map<number, ManuscriptDraftEntry>>;
  findRecentBackgroundExcerpt(
    paths: StoryboardProjectPaths,
    currentScene: Pick<SceneFile, 'order'>,
    scenes: readonly SceneFile[],
    backgroundId: string,
  ): Promise<string | undefined>;
}

export interface ISceneBatchRepository {
  listStoryboardScenes(): Promise<BatchSceneList>;
}

export type BatchSceneList = {
  readonly projectCount: number;
  readonly scenes: readonly StoryUri[];
};
