import type { IFileSystem } from '@storyboard/story-host';
import type { IConfigFileAccess } from '@storyboard/story-settings';

import { WebUri } from '#host-web/webUri';

const missingFileVersion: string = 'missing';

export class PreloadedConfigFileAccess implements IConfigFileAccess {
  private readonly texts: Map<string, string> = new Map<string, string>();
  private readonly versions: Map<string, number> = new Map<string, number>();
  private pendingWrite: Promise<void> = Promise.resolve();

  private constructor(
    private readonly fileSystem: IFileSystem,
    private readonly onWriteFailure: (error: unknown) => void,
  ) {}

  public static async load(
    fileSystem: IFileSystem,
    files: readonly string[],
    onWriteFailure: (error: unknown) => void,
  ): Promise<PreloadedConfigFileAccess> {
    const access: PreloadedConfigFileAccess = new PreloadedConfigFileAccess(fileSystem, onWriteFailure);
    for (const file of files) {
      const uri: WebUri = WebUri.file(file);
      if (await fileSystem.exists(uri)) {
        access.texts.set(file, new TextDecoder().decode(await fileSystem.readFile(uri)));
        access.versions.set(file, 1);
      }
    }
    return access;
  }

  public readText(file: string): string | undefined {
    return this.texts.get(file);
  }

  public writeText(file: string, text: string): void {
    this.texts.set(file, text);
    this.versions.set(file, (this.versions.get(file) ?? 0) + 1);
    const content: Uint8Array = new TextEncoder().encode(text);
    this.pendingWrite = this.pendingWrite
      .then(() => this.fileSystem.writeFile(WebUri.file(file), content))
      .catch(this.onWriteFailure);
  }

  public versionOf(file: string): string {
    const version: number | undefined = this.versions.get(file);
    return version === undefined ? missingFileVersion : String(version);
  }

  public whenWritten(): Promise<void> {
    return this.pendingWrite;
  }
}
