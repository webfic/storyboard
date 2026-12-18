import { storyboardCommandIds } from '@/contributionIds';
import type { IExtensionCommand } from '@/presentation/commands/extensionCommand';
import * as vscode from 'vscode';

import type { IChronologyPanel } from '@/presentation/providers/ChronologyPanelProvider';

export class OpenChronologyCommand implements IExtensionCommand {
  public readonly id: string = storyboardCommandIds.chronologyOpen;

  public constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly chronologyPanel: IChronologyPanel,
  ) {}

  public run(): void {
    this.chronologyPanel.reveal(this.context.extensionUri);
  }
}
