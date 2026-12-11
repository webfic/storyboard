import * as vscode from 'vscode';

import type { StoryUri, StoryWorkspaceFolder } from '@storyboard/story-format';
import type { IWorkspaceLocator } from '@storyboard/story-host';

export class VscodeWorkspaceLocator implements IWorkspaceLocator {
  public folders(): readonly StoryWorkspaceFolder[] {
    return vscode.workspace.workspaceFolders ?? [];
  }

  public folderFor(uri: StoryUri): StoryWorkspaceFolder | undefined {
    return vscode.workspace.getWorkspaceFolder(uri as vscode.Uri);
  }
}
