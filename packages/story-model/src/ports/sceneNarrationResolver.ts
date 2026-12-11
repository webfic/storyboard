import type { NarrationDirective } from '#model/format/narrator';
import type { StoryboardProject } from '#model/format/project';
import type { SceneFile } from '#model/format/scene';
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
