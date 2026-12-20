import { draftPath } from '@storyboard/story-model';
import type {
  ISceneCacheRepository,
  ISceneRepository,
  SceneCacheRecord,
} from '@storyboard/story-model';
import { parseDraft, readDraftFile } from '@storyboard/story-format';
import type {
  SceneStoryState,
  StoryUri,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';

export interface DraftInputRecordDependencies {
  readonly fileSystem: IFileSystem;
  readonly scenes: ISceneRepository;
  readonly sceneCache: ISceneCacheRepository;
}

export interface DraftInputLocation {
  readonly workspaceRoot: StoryUri;
  readonly stem: string;
  readonly cacheUri: StoryUri;
}

export class DraftInputRecord {
  public constructor(private readonly dependencies: DraftInputRecordDependencies) {}

  public async readRecordedHash(location: DraftInputLocation): Promise<string | undefined> {
    const handWrittenHash: string | undefined = await this.readHandWrittenHash(location);
    if (handWrittenHash !== undefined) {
      return handWrittenHash;
    }

    const hasCacheRecord: boolean = await this.dependencies.fileSystem.exists(location.cacheUri);

    return hasCacheRecord
      ? await this.readCachedHash(location.cacheUri)
      : await this.readLedgerHash(location);
  }

  private async readHandWrittenHash(location: DraftInputLocation): Promise<string | undefined> {
    try {
      const draftUri: StoryUri = draftPath(location.workspaceRoot, location.stem);
      return parseDraft(await readDraftFile(draftUri, this.dependencies.fileSystem)).inputHash;
    } catch {
      return undefined;
    }
  }

  private async readCachedHash(cacheUri: StoryUri): Promise<string | undefined> {
    try {
      const record: SceneCacheRecord = await this.dependencies.sceneCache.read(cacheUri);
      return record.inputHash;
    } catch {
      return undefined;
    }
  }

  private async readLedgerHash(location: DraftInputLocation): Promise<string | undefined> {
    const state: SceneStoryState | undefined = await this.dependencies.scenes.readState(
      location.workspaceRoot,
      location.stem,
    );
    return state?.inputHash;
  }
}
