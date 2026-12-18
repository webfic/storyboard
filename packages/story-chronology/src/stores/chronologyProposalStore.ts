import { joinStoryPath, STORYBOARD_RELATIVE_PATHS, type StoryUri } from '@storyboard/story-format';
import type { IFileSystem } from '@storyboard/story-host';

import {
  emptyChronologyProposalBook,
  parseChronologyProposalBook,
  serializeChronologyProposalBook,
  type ChronologyProposalBook,
} from '#chronology/rules/chronologyProposals';

export class ChronologyProposalStore {
  public constructor(private readonly fileSystem: IFileSystem) {}

  public async read(workspaceRoot: StoryUri): Promise<ChronologyProposalBook> {
    const uri: StoryUri = this.bookUri(workspaceRoot);
    return (await this.fileSystem.exists(uri))
      ? parseChronologyProposalBook(new TextDecoder().decode(await this.fileSystem.readFile(uri)))
      : emptyChronologyProposalBook;
  }

  public async write(workspaceRoot: StoryUri, book: ChronologyProposalBook): Promise<void> {
    await this.fileSystem.createDirectory(joinStoryPath(workspaceRoot, ...STORYBOARD_RELATIVE_PATHS.cacheDirectory.split('/')));
    await this.fileSystem.writeFile(this.bookUri(workspaceRoot), new TextEncoder().encode(serializeChronologyProposalBook(book)));
  }

  private bookUri(workspaceRoot: StoryUri): StoryUri {
    return joinStoryPath(workspaceRoot, ...STORYBOARD_RELATIVE_PATHS.chronologyProposals.split('/'));
  }
}
