import type {
  StoryUri,
  Draft,
  ManuscriptDraftEntry,
  SceneFile,
  StoryboardProjectPaths,
  SceneCacheRecord,
} from '@storyboard/story-model';
import type { IBackgroundFactConflictStore } from '@storyboard/story-cards';
import type {
  IBackgroundMemoryStore,
  IPersonaMemoryStore,
  ISceneDialogueStore,
} from '#engine/pipeline/memoryStore';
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

export interface SceneMemory {
  readonly personaStore: IPersonaMemoryStore;
  readonly backgroundStore: IBackgroundMemoryStore;
  readonly backgroundFactConflictStore: IBackgroundFactConflictStore;
  readonly dialogueStore: ISceneDialogueStore;
}

export interface ISceneMemoryStores {
  open(threadPaths: StoryboardProjectPaths, sceneStem: string): SceneMemory;
}

export interface ISceneCacheRepository {
  read(uri: StoryUri): Promise<SceneCacheRecord>;
  write(uri: StoryUri, record: SceneCacheRecord): Promise<void>;
  ensureDirectory(uri: StoryUri): Promise<void>;
}

export interface ISceneBatchRepository {
  listStoryboardScenes(): Promise<BatchSceneList>;
}

export type BatchSceneList = {
  readonly projectCount: number;
  readonly scenes: readonly StoryUri[];
};
