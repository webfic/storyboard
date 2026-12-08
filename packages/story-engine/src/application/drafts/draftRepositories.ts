import type {
  StoryUri,
  Draft,
  ManuscriptDraftEntry,
  NarrativeContext,
  NarrativeContextOptions,
  ProjectFormat,
  SceneBeat,
  SceneBeatDetail,
  SceneBundleContent,
  SceneCard,
  SceneContext,
  SceneContextWorkspacePaths,
  SceneFile,
  SceneStoryState,
  StatementSource,
  StoryboardProject,
  StoryboardProjectPaths,
  StoryState,
  StoryStructure,
  StructureSceneEntry,
  SceneCacheRecord,
} from '@storyboard/story-model';
import type { BundleWarning } from '#engine/persistence/bundles/elementBundleRepository';
import type {
  IBackgroundFactConflictStore,
  IBackgroundMemoryStore,
  IPersonaMemoryStore,
  ISceneDialogueStore,
} from '#engine/pipeline/memoryStore';
import type { IStoryboardLogger } from '#engine/ports/logger';

export interface IProjectRepository {
  read(uri: StoryUri): Promise<StoryboardProject>;
  write(uri: StoryUri, project: StoryboardProject): Promise<void>;
}

export interface SceneRosterEntry {
  readonly file: SceneFile;
  readonly content: SceneBundleContent;
  readonly path: string;
  readonly entry?: StructureSceneEntry;
}

export interface SceneRoster {
  readonly entries: readonly SceneRosterEntry[];
  readonly scenes: readonly SceneFile[];
  readonly structure: StoryStructure;
  readonly warnings: readonly BundleWarning[];
}

export interface WriteSceneCardOptions {
  readonly source: StatementSource;
  readonly slug?: string;
}

export interface WrittenScene {
  readonly stem: string;
  readonly uri: StoryUri;
  readonly isNew: boolean;
}

export interface ISceneRepository {
  loadRoster(workspaceRoot: StoryUri): Promise<SceneRoster>;
  find(workspaceRoot: StoryUri, reference: string): Promise<SceneRosterEntry | undefined>;
  readByUri(sceneUri: StoryUri): Promise<SceneFile>;
  sceneUri(workspaceRoot: StoryUri, stem: string): StoryUri;
  readState(workspaceRoot: StoryUri, stem: string): Promise<SceneStoryState | undefined>;
  writeState(
    workspaceRoot: StoryUri,
    stem: string,
    state: SceneStoryState | undefined,
  ): Promise<void>;
  writeCard(
    workspaceRoot: StoryUri,
    card: SceneCard,
    options: WriteSceneCardOptions,
  ): Promise<WrittenScene>;
  writeBeats(workspaceRoot: StoryUri, stem: string, beats: readonly SceneBeat[]): Promise<void>;
  writeBeatsByUri(sceneUri: StoryUri, beats: readonly SceneBeat[]): Promise<void>;
  writeSlug(workspaceRoot: StoryUri, stem: string, slug: string): Promise<void>;
  writeTargetWordCount(
    workspaceRoot: StoryUri,
    stem: string,
    targetWordCount: number | undefined,
  ): Promise<void>;
  writeStructure(workspaceRoot: StoryUri, structure: StoryStructure): Promise<void>;
  rewriteContent(
    workspaceRoot: StoryUri,
    entry: SceneRosterEntry,
    content: SceneBundleContent,
  ): Promise<void>;
  removeBundle(workspaceRoot: StoryUri, relativePath: string): Promise<void>;
  findUnknownBeatReferences(
    workspaceRoot: StoryUri,
    beat: SceneBeatDetail,
  ): Promise<readonly string[]>;
}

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

export interface DraftInputLocation {
  readonly workspaceRoot: StoryUri;
  readonly stem: string;
  readonly cacheUri: StoryUri;
}

export interface IDraftInputRecord {
  readRecordedHash(location: DraftInputLocation): Promise<string | undefined>;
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

export interface SceneStemChange {
  readonly sceneId: string;
  readonly fromStem: string;
  readonly toStem: string;
}

export interface ISceneRenumberer {
  placeAfter(
    workspaceRoot: StoryUri,
    sceneId: string,
    afterSceneId: string | undefined,
  ): Promise<readonly SceneStemChange[]>;
  withdraw(workspaceRoot: StoryUri, sceneId: string): Promise<void>;
  renumber(workspaceRoot: StoryUri): Promise<readonly SceneStemChange[]>;
  resume(workspaceRoot: StoryUri): Promise<boolean>;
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
