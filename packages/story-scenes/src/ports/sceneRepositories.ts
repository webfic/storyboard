import type {
  StoryUri,
  SceneBeat,
  SceneBeatDetail,
  SceneCard,
  SceneFile,
  SceneStoryState,
  StatementSource,
  StoryStructure,
  StructureSceneEntry,
  ChapterPlan,
} from '@storyboard/story-model';
import type { SceneBundleContent } from '#scenes/rules/sceneProjection';
import type { BundleWarning } from '@storyboard/story-bundles';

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

export interface IChapterOutlineStore {
  load(workspaceRoot: StoryUri): Promise<ChapterPlan>;
}
