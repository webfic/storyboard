import type { SceneListItem } from '#ui/lib/types';

export interface SceneChapterGroup {
  readonly title: string | undefined;
  readonly scenes: readonly SceneListItem[];
}

export interface ChapterStems {
  readonly title: string;
  readonly stems: readonly string[];
}

export function groupScenesByChapter(
  scenes: readonly SceneListItem[],
  chapters: readonly ChapterStems[],
): SceneChapterGroup[] {
  const sceneByStem: Map<string, SceneListItem> = new Map(
    scenes.map((scene: SceneListItem): [string, SceneListItem] => [scene.stem, scene]),
  );
  const placed: Set<string> = new Set<string>();
  const groups: SceneChapterGroup[] = [];

  for (const chapter of chapters) {
    const chapterScenes: SceneListItem[] = chapter.stems
      .map((stem: string): SceneListItem | undefined => sceneByStem.get(stem))
      .filter((scene: SceneListItem | undefined): scene is SceneListItem => scene !== undefined);
    chapterScenes.forEach((scene: SceneListItem): void => void placed.add(scene.stem));
    if (chapterScenes.length > 0) {
      groups.push({ title: chapter.title, scenes: chapterScenes });
    }
  }

  const unplaced: SceneListItem[] = scenes
    .filter((scene: SceneListItem): boolean => !placed.has(scene.stem))
    .sort((left: SceneListItem, right: SceneListItem): number => left.order - right.order);
  if (unplaced.length > 0) {
    groups.push({ title: undefined, scenes: unplaced });
  }
  return groups;
}
