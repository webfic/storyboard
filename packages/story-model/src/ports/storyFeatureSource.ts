import type { StoryUri } from '#model/format/storyUri';
import type { StoryboardProject } from '#model/format/project';
import type { SceneFile } from '#model/format/scene';
import type { StoryboardCard } from '#model/format/card';

export interface StoryFileSnapshot {
  readonly uri: StoryUri;
  readonly sha256: string;
  readonly kind?: 'file' | 'directory';
}

export interface StoryFeatureSource {
  readonly workspaceRoot: StoryUri;
  readonly project: StoryboardProject;
  readonly scenes: readonly SceneFile[];
  readonly cards: readonly StoryboardCard[];
  readonly canonText: string;
  readonly snapshots: readonly StoryFileSnapshot[];
}

export interface IStoryFeatureRepository {
  load(workspaceRoot: StoryUri): Promise<StoryFeatureSource>;
  hasCurrentSnapshots(snapshots: readonly StoryFileSnapshot[]): Promise<boolean>;
}
