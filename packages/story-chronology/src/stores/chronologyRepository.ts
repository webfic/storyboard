import { getStoryboardProjectPaths, type IChronologyRepository } from '@storyboard/story-model';
import {
  STORYBOARD_RELATIVE_PATHS,
  parseStoryChronology,
  serializeStoryChronology,
  type StoryChronology,
  type StoryUri,
} from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';

export class ChronologyRepository implements IChronologyRepository {
  public constructor(private readonly fileSystem: IFileSystem) {}

  public async read(workspaceRoot: StoryUri): Promise<StoryChronology | undefined> {
    const uri: StoryUri = getStoryboardProjectPaths(workspaceRoot).chronology;
    if (!(await this.fileSystem.exists(uri))) {
      return undefined;
    }

    return parseStoryChronology(
      new TextDecoder().decode(await this.fileSystem.readFile(uri)),
      STORYBOARD_RELATIVE_PATHS.chronology,
    );
  }

  public async write(workspaceRoot: StoryUri, chronology: StoryChronology): Promise<void> {
    await this.fileSystem.writeFile(
      getStoryboardProjectPaths(workspaceRoot).chronology,
      new TextEncoder().encode(serializeStoryChronology(chronology)),
    );
  }
}
