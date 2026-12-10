import type { StoryUri } from '#model/format/storyUri';
import type { StoryboardProject } from '#model/format/project';
import type { OutlineCharacterBrief, ChapterPlan, OutlineSynopsis } from '#model/format/outline';
import type { GeneratedSceneSeed } from '#model/domain/sceneSeedFactory';

export interface IProjectRepository {
  read(uri: StoryUri): Promise<StoryboardProject>;
  write(uri: StoryUri, project: StoryboardProject): Promise<void>;
}

export interface INovelOutlineRepository {
  hasChapterPlan(workspaceRoot: StoryUri): Promise<boolean>;
  loadCharacterBriefs(workspaceRoot: StoryUri): Promise<readonly OutlineCharacterBrief[]>;
  loadChapterPlan(workspaceRoot: StoryUri): Promise<ChapterPlan>;
  recordSeeded(
    workspaceRoot: StoryUri,
    plan: ChapterPlan,
    seeds: readonly GeneratedSceneSeed[],
  ): Promise<void>;
  loadSynopsis(workspaceRoot: StoryUri): Promise<OutlineSynopsis | undefined>;
  saveSynopsis(workspaceRoot: StoryUri, synopsis: OutlineSynopsis): Promise<void>;
  save(
    workspaceRoot: StoryUri,
    synopsis: OutlineSynopsis,
    chapterPlan: ChapterPlan,
  ): Promise<StoryUri>;
}

export interface ISceneSeedRepository {
  saveSeeds(workspaceRoot: StoryUri, seeds: readonly GeneratedSceneSeed[]): Promise<void>;
  listSceneStemsByOrder(workspaceRoot: StoryUri): Promise<ReadonlyMap<number, string>>;
  saveMissingSeeds(workspaceRoot: StoryUri, seeds: readonly GeneratedSceneSeed[]): Promise<number>;
}

export interface IOutlineRepository {
  hasExisting(workspaceRoot: StoryUri): Promise<boolean>;
  loadSynopsis(workspaceRoot: StoryUri): Promise<OutlineSynopsis | undefined>;
  loadCharacterBriefs(workspaceRoot: StoryUri): Promise<readonly OutlineCharacterBrief[]>;
  loadNarratorIds(workspaceRoot: StoryUri): Promise<readonly string[]>;
  loadProject(workspaceRoot: StoryUri): Promise<StoryboardProject>;
  save(
    workspaceRoot: StoryUri,
    synopsis: OutlineSynopsis,
    chapterPlan: ChapterPlan,
  ): Promise<StoryUri>;
}
