import type { StoryUri, StoryWorkspaceFolder } from '@storyboard/story-format';
import type { IWorkspaceLocator } from '#host/ports/workspaceLocator';

export class SingleWorkspaceLocator implements IWorkspaceLocator {
  public constructor(private readonly root: StoryWorkspaceFolder) {}

  public folders(): readonly StoryWorkspaceFolder[] {
    return [this.root];
  }

  public folderFor(uri: StoryUri): StoryWorkspaceFolder | undefined {
    const rootPath: string = this.root.uri.path.replace(/\/$/, '');
    return uri.path === rootPath || uri.path.startsWith(`${rootPath}/`) ? this.root : undefined;
  }
}
