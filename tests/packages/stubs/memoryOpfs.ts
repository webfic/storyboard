import type {
  OpfsDirectoryHandle,
  OpfsFileContent,
  OpfsFileHandle,
  OpfsSyncAccess,
} from '../../../packages/story-host-web/src/opfsHandles';

function notFound(name: string): Error {
  const error: Error = new Error(`${name} 이(가) 없습니다`);
  error.name = 'NotFoundError';
  return error;
}

export class MemoryOpfsFile implements OpfsFileHandle {
  public readonly kind = 'file' as const;
  public bytes: Uint8Array = new Uint8Array();
  public lastModified: number = 0;

  public constructor(public readonly name: string) {}

  public async getFile(): Promise<OpfsFileContent> {
    const bytes: Uint8Array = this.bytes;
    return {
      lastModified: this.lastModified,
      arrayBuffer: async (): Promise<ArrayBuffer> => bytes.slice().buffer,
    };
  }

  public async createSyncAccessHandle(): Promise<OpfsSyncAccess> {
    return {
      truncate: (size: number): void => {
        this.bytes = this.bytes.slice(0, size);
      },
      write: (buffer: Uint8Array, options: { readonly at: number }): number => {
        const next: Uint8Array = new Uint8Array(Math.max(this.bytes.length, options.at + buffer.length));
        next.set(this.bytes);
        next.set(buffer, options.at);
        this.bytes = next;
        this.lastModified += 1;
        return buffer.length;
      },
      flush: (): void => undefined,
      close: (): void => undefined,
    };
  }
}

export class MemoryOpfsDirectory implements OpfsDirectoryHandle {
  public readonly kind = 'directory' as const;
  public readonly children: Map<string, MemoryOpfsDirectory | MemoryOpfsFile> = new Map();

  public constructor(public readonly name: string = '') {}

  public async getDirectoryHandle(name: string, options?: { readonly create?: boolean }): Promise<OpfsDirectoryHandle> {
    const existing: MemoryOpfsDirectory | MemoryOpfsFile | undefined = this.children.get(name);
    if (existing instanceof MemoryOpfsDirectory) {
      return existing;
    }
    if (existing !== undefined || options?.create !== true) {
      throw notFound(name);
    }
    const created: MemoryOpfsDirectory = new MemoryOpfsDirectory(name);
    this.children.set(name, created);
    return created;
  }

  public async getFileHandle(name: string, options?: { readonly create?: boolean }): Promise<OpfsFileHandle> {
    const existing: MemoryOpfsDirectory | MemoryOpfsFile | undefined = this.children.get(name);
    if (existing instanceof MemoryOpfsFile) {
      return existing;
    }
    if (existing !== undefined || options?.create !== true) {
      throw notFound(name);
    }
    const created: MemoryOpfsFile = new MemoryOpfsFile(name);
    this.children.set(name, created);
    return created;
  }

  public async removeEntry(name: string): Promise<void> {
    if (!this.children.delete(name)) {
      throw notFound(name);
    }
  }

  public async *entries(): AsyncIterable<[string, OpfsDirectoryHandle | OpfsFileHandle]> {
    for (const entry of this.children) {
      yield entry;
    }
  }
}
