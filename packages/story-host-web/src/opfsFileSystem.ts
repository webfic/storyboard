import type { StoryUri } from '@storyboard/story-format';
import type { FileSystemDirectoryEntry, IFileSystem } from '@storyboard/story-host';

import type {
  OpfsDirectoryHandle,
  OpfsFileHandle,
  OpfsSyncAccess,
} from '#host-web/opfsHandles';
import { WebUri } from '#host-web/webUri';

type OpfsEntry = OpfsDirectoryHandle | OpfsFileHandle;

const missingModifiedTime: number = 0;

export class OpfsFileSystem implements IFileSystem {
  public constructor(private readonly root: OpfsDirectoryHandle) {}

  public async readFile(uri: StoryUri): Promise<Uint8Array> {
    const file: OpfsFileHandle = await this.fileAt(uri, { shouldCreate: false });
    return new Uint8Array(await (await file.getFile()).arrayBuffer());
  }

  public async writeFile(uri: StoryUri, content: Uint8Array): Promise<void> {
    const file: OpfsFileHandle = await this.fileAt(uri, { shouldCreate: true });
    const access: OpfsSyncAccess = await file.createSyncAccessHandle();
    try {
      access.truncate(0);
      access.write(content, { at: 0 });
      access.flush();
    } finally {
      access.close();
    }
  }

  public async createDirectory(uri: StoryUri): Promise<void> {
    await this.directoryAt(segmentsOf(uri), { shouldCreate: true });
  }

  public async exists(uri: StoryUri): Promise<boolean> {
    return (await this.entryAt(uri)) !== undefined;
  }

  public async listFileNames(uri: StoryUri): Promise<readonly string[]> {
    return (await this.readDirectory(uri))
      .filter(([, info]: FileSystemDirectoryEntry): boolean => info.type === 'file')
      .map(([name]: FileSystemDirectoryEntry): string => name);
  }

  public async readDirectory(uri: StoryUri): Promise<FileSystemDirectoryEntry[]> {
    const directory: OpfsDirectoryHandle = await this.directoryAt(segmentsOf(uri), { shouldCreate: false });
    const entries: FileSystemDirectoryEntry[] = [];
    for await (const [name, handle] of directory.entries()) {
      entries.push([name, { type: handle.kind === 'directory' ? 'directory' : 'file' }]);
    }
    return entries;
  }

  public async delete(uri: StoryUri): Promise<void> {
    const segments: string[] = segmentsOf(uri);
    const name: string | undefined = segments.pop();
    if (name === undefined) {
      return;
    }
    try {
      const parent: OpfsDirectoryHandle = await this.directoryAt(segments, { shouldCreate: false });
      await parent.removeEntry(name, { recursive: true });
    } catch (error: unknown) {
      if (!isNotFound(error)) {
        throw error;
      }
    }
  }

  public async modifiedTime(uri: StoryUri): Promise<number> {
    const entry: OpfsEntry | undefined = await this.entryAt(uri);
    return entry?.kind === 'file' ? (await entry.getFile()).lastModified : missingModifiedTime;
  }

  public async isRealPathInside(uri: StoryUri, root: StoryUri): Promise<boolean> {
    const target: string = WebUri.normalize(uri.path);
    const base: string = WebUri.normalize(root.path);
    return target === base || target.startsWith(base === '/' ? '/' : `${base}/`);
  }

  private async entryAt(uri: StoryUri): Promise<OpfsEntry | undefined> {
    const segments: string[] = segmentsOf(uri);
    const name: string | undefined = segments.pop();
    if (name === undefined) {
      return this.root;
    }
    try {
      const parent: OpfsDirectoryHandle = await this.directoryAt(segments, { shouldCreate: false });
      for await (const [entryName, handle] of parent.entries()) {
        if (entryName === name) {
          return handle;
        }
      }
      return undefined;
    } catch (error: unknown) {
      if (isNotFound(error)) {
        return undefined;
      }
      throw error;
    }
  }

  private async fileAt(uri: StoryUri, options: { readonly shouldCreate: boolean }): Promise<OpfsFileHandle> {
    const segments: string[] = segmentsOf(uri);
    const name: string | undefined = segments.pop();
    if (name === undefined) {
      throw new Error(`파일 주소가 아닙니다: ${uri.toString()}`);
    }
    const parent: OpfsDirectoryHandle = await this.directoryAt(segments, options);
    return await parent.getFileHandle(name, { create: options.shouldCreate });
  }

  private async directoryAt(
    segments: readonly string[],
    options: { readonly shouldCreate: boolean },
  ): Promise<OpfsDirectoryHandle> {
    let directory: OpfsDirectoryHandle = this.root;
    for (const segment of segments) {
      directory = await directory.getDirectoryHandle(segment, { create: options.shouldCreate });
    }
    return directory;
  }
}

function segmentsOf(uri: StoryUri): string[] {
  return WebUri.normalize(uri.path)
    .split('/')
    .filter((segment: string): boolean => segment.length > 0);
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && (error.name === 'NotFoundError' || error.name === 'TypeMismatchError');
}
