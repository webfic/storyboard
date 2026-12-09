import type {
  StoryUri,
  StoryboardProjectPaths,
  SceneCacheRecord,
  ChapterPlan,
  ChapterSummary,
  ManuscriptDraftEntry,
} from '@storyboard/story-model';
import type { IBackgroundFactConflictStore } from '@storyboard/story-cards';
import type {
  IBackgroundMemoryStore,
  IPersonaMemoryStore,
  ISceneDialogueStore,
} from '#memory/ports/memoryStores';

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

export type ManuscriptAssemblySource = {
  readonly draftsByOrder: ReadonlyMap<number, ManuscriptDraftEntry>;
  readonly plan: ChapterPlan;
  readonly projectName: string;
};

export interface IChapterSummaryRepository {
  hasChapterPlan(workspaceRoot: StoryUri): Promise<boolean>;
  loadAssemblySource(workspaceRoot: StoryUri): Promise<ManuscriptAssemblySource>;
  readChapterSummaries(workspaceRoot: StoryUri): Promise<ChapterSummary[]>;
  saveChapterSummaries(
    workspaceRoot: StoryUri,
    summaries: readonly ChapterSummary[],
  ): Promise<void>;
}

export interface IChapterSummaryLedger {
  read(workspaceRoot: StoryUri, threadId: string): Promise<ChapterSummary[]>;
  readMarkdown(workspaceRoot: StoryUri, threadId: string): Promise<string | undefined>;
  write(
    workspaceRoot: StoryUri,
    threadId: string,
    summaries: readonly ChapterSummary[],
  ): Promise<void>;
}
