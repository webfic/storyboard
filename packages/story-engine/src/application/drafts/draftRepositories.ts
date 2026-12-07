import type {
  StoryUri,
  Draft,
  NarrativeContext,
  NarrativeContextOptions,
  ProjectFormat,
  SceneBeat,
  SceneContext,
  SceneContextWorkspacePaths,
  SceneFile,
  StoryboardProject,
  StoryboardProjectPaths,
  StoryState,
  SceneCacheRecord,
} from '@storyboard/story-model';

export interface IProjectRepository {
  read(uri: StoryUri): Promise<StoryboardProject>;
  write(uri: StoryUri, project: StoryboardProject): Promise<void>;
}

export interface ISceneRepository {
  read(uri: StoryUri): Promise<SceneFile>;
  writeBeats(uri: StoryUri, beats: readonly SceneBeat[]): Promise<void>;
}

export interface IDraftRepository {
  write(uri: StoryUri, draft: Draft): Promise<void>;
}

export interface ISceneCacheRepository {
  read(uri: StoryUri): Promise<SceneCacheRecord>;
  write(uri: StoryUri, record: SceneCacheRecord): Promise<void>;
  ensureDirectory(uri: StoryUri): Promise<void>;
}

export interface ISceneBatchRepository {
  listStoryboardScenes(): Promise<BatchSceneList>;
}

export interface ISceneContextReader {
  build(paths: SceneContextWorkspacePaths, scene: SceneFile): Promise<SceneContext>;
  buildNarrative(
    paths: SceneContextWorkspacePaths,
    context: SceneContext,
    options?: NarrativeContextOptions,
  ): Promise<NarrativeContext>;
}

export interface IStoryLedger {
  read(workspaceRoot: StoryUri, threadId: string): Promise<StoryState>;
  write(workspaceRoot: StoryUri, threadId: string, state: StoryState): Promise<void>;
}

export interface SceneInputHashSettings {
  readonly format: ProjectFormat;
  readonly sceneBreakJoiner: string | undefined;
}

export interface ISceneInputHasher {
  computeCurrent(
    paths: StoryboardProjectPaths,
    stem: string,
    settings: SceneInputHashSettings,
  ): Promise<string | undefined>;
}

export type BatchSceneList = {
  readonly projectCount: number;
  readonly scenes: readonly StoryUri[];
};
