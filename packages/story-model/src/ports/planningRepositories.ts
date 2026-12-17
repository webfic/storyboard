import type {
  StoryChronology,
  StoryUri,
  StoryboardProject,
  OutlineCharacterBrief,
  ChapterPlan,
  OutlineSynopsis,
} from '@storyboard/story-format';
import type { GeneratedSceneSeed } from '#model/domain/sceneSeedFactory';

export interface IProjectRepository {
  read(uri: StoryUri): Promise<StoryboardProject>;
  write(uri: StoryUri, project: StoryboardProject): Promise<void>;
}

export interface IChronologyRepository {
  read(workspaceRoot: StoryUri): Promise<StoryChronology | undefined>;
  write(workspaceRoot: StoryUri, chronology: StoryChronology): Promise<void>;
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
