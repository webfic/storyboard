import type { StoryUri } from '@storyboard/story-format';
import type { FileSystemDirectoryEntry, IFileSystem } from '@storyboard/story-host';

export class NoticingFileSystem implements IFileSystem {
  public constructor(
    private readonly inner: IFileSystem,
    private readonly onWrite: (uri: StoryUri) => void,
  ) {}

  public readFile(uri: StoryUri): Promise<Uint8Array> {
    return this.inner.readFile(uri);
  }

  public async writeFile(uri: StoryUri, content: Uint8Array): Promise<void> {
    await this.inner.writeFile(uri, content);
    this.onWrite(uri);
  }

  public createDirectory(uri: StoryUri): Promise<void> {
    return this.inner.createDirectory(uri);
  }

  public exists(uri: StoryUri): Promise<boolean> {
    return this.inner.exists(uri);
  }

  public listFileNames(uri: StoryUri): Promise<readonly string[]> {
    return this.inner.listFileNames(uri);
  }

  public readDirectory(uri: StoryUri): Promise<FileSystemDirectoryEntry[]> {
    return this.inner.readDirectory(uri);
  }

  public async delete(uri: StoryUri): Promise<void> {
    await this.inner.delete(uri);
    this.onWrite(uri);
  }

  public modifiedTime(uri: StoryUri): Promise<number> {
    return this.inner.modifiedTime(uri);
  }

  public isRealPathInside(uri: StoryUri, root: StoryUri): Promise<boolean> {
    return this.inner.isRealPathInside(uri, root);
  }
}
