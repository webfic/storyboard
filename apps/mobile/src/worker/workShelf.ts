import type { FileSystemDirectoryEntry, IFileSystem } from '@storyboard/story-host';
import { WebUri } from '@storyboard/story-host-web';

import { worksDirectory } from '@/shared/hostMessages';

const largestNameLength: number = 60;
const fallbackFolderName: string = 'work';

export class WorkShelf {
  public constructor(private readonly fileSystem: IFileSystem) {}

  public static folderNameOf(title: string): string {
    const name: string = title
      .trim()
      .replace(/[\\/:*?"<>|.]+/g, ' ')
      .replace(/\s+/g, '-')
      .slice(0, largestNameLength)
      .replace(/^-+|-+$/g, '');
    return name.length === 0 ? fallbackFolderName : name;
  }

  public pathOf(folder: string): string {
    return `${worksDirectory}/${folder}`;
  }

  public async list(): Promise<readonly string[]> {
    const shelf: WebUri = WebUri.file(worksDirectory);
    if (!(await this.fileSystem.exists(shelf))) {
      return [];
    }
    return (await this.fileSystem.readDirectory(shelf))
      .filter(([, info]: FileSystemDirectoryEntry): boolean => info.type === 'directory')
      .map(([name]: FileSystemDirectoryEntry): string => name)
      .sort((left: string, right: string): number => left.localeCompare(right, 'ko'));
  }

  public async createFolder(title: string): Promise<string> {
    const existing: ReadonlySet<string> = new Set(await this.list());
    const base: string = WorkShelf.folderNameOf(title);
    let folder: string = base;
    for (let copy: number = 2; existing.has(folder); copy += 1) {
      folder = `${base}-${copy}`;
    }
    await this.fileSystem.createDirectory(WebUri.file(this.pathOf(folder)));
    return folder;
  }
}
