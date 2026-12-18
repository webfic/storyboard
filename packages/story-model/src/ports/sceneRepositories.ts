import type {
  SceneFile,
  SceneCard,
  SceneBeat,
  SceneBeatDetail,
  StructureSceneEntry,
  StoryStructure,
  StatementSource,
  Statement,
  StoryUri,
  SceneStoryState,
  ChapterPlan,
  SceneHeader,
  SceneAnchor,
  Beat,
} from '@storyboard/story-format';
import type { BundleWarning } from '@storyboard/story-contracts';
import type { SceneDialogueRecord } from '#model/domain/files/sceneDialogue';
import type { GeneratedSceneSeed } from '#model/domain/sceneSeedFactory';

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
  writeAnchors(workspaceRoot: StoryUri, stem: string, anchors: readonly SceneAnchor[]): Promise<void>;
  writeStructure(workspaceRoot: StoryUri, structure: StoryStructure): Promise<void>;
  rewriteContent(
    workspaceRoot: StoryUri,
    entry: SceneRosterEntry,
    content: SceneBundleContent,
  ): Promise<void>;
  removeBundle(workspaceRoot: StoryUri, relativePath: string): Promise<void>;
  readDialogue(workspaceRoot: StoryUri, stem: string): Promise<SceneDialogueRecord | undefined>;
  writeDialogue(workspaceRoot: StoryUri, stem: string, record: SceneDialogueRecord): Promise<void>;
  findUnknownBeatReferences(
    workspaceRoot: StoryUri,
    beat: SceneBeatDetail,
  ): Promise<readonly string[]>;
  findCharacterSlug(workspaceRoot: StoryUri, reference: string): Promise<string | undefined>;
}

export interface IChapterOutlineStore {
  load(workspaceRoot: StoryUri): Promise<ChapterPlan>;
  save(workspaceRoot: StoryUri, plan: ChapterPlan): Promise<void>;
  recordSeeded(
    workspaceRoot: StoryUri,
    plan: ChapterPlan,
    seeds: readonly GeneratedSceneSeed[],
  ): Promise<void>;
}

export interface SceneBundleContent {
  readonly header: SceneHeader;
  readonly statements: readonly Statement[];
  readonly beats: readonly Beat[];
  readonly summaryText?: string;
}
