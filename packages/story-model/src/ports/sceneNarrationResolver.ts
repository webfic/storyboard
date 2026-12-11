import type { NarrationDirective, StoryboardProject, SceneFile } from '@storyboard/story-format';
import type { StoryboardProjectPaths } from '#model/paths/projectPaths';

export interface ChapterNarrationDefaults {
  readonly narrator?: string;
  readonly thread?: string;
}

export interface ISceneNarrationResolver {
  readChapterDefaults(
    paths: StoryboardProjectPaths,
    sceneOrder: number,
  ): Promise<ChapterNarrationDefaults>;
  resolveNarration(
    paths: StoryboardProjectPaths,
    scene: SceneFile,
    project: StoryboardProject,
    chapterDefaults: ChapterNarrationDefaults,
  ): Promise<NarrationDirective | undefined>;
}
