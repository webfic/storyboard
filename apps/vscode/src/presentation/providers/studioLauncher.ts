import * as vscode from 'vscode';

import type { StudioCreatableKind } from '@storyboard/story-contracts';
import { sidebarViewIds } from '@/contributionIds';

export class StudioLauncher implements vscode.Disposable {
  private readonly createRequests: vscode.EventEmitter<StudioCreatableKind> =
    new vscode.EventEmitter<StudioCreatableKind>();
  private readonly questionRequests: vscode.EventEmitter<void> = new vscode.EventEmitter<void>();
  private pendingKind: StudioCreatableKind | undefined;
  private isQuestionPending: boolean = false;

  public readonly onDidRequestCreate: vscode.Event<StudioCreatableKind> = this.createRequests.event;
  public readonly onDidRequestQuestions: vscode.Event<void> = this.questionRequests.event;

  public async requestCreate(kind: StudioCreatableKind): Promise<void> {
    this.pendingKind = kind;
    await vscode.commands.executeCommand(`${sidebarViewIds.studio}.focus`);
    this.createRequests.fire(kind);
  }

  public async requestQuestions(): Promise<void> {
    this.isQuestionPending = true;
    await vscode.commands.executeCommand(`${sidebarViewIds.studio}.focus`);
    this.questionRequests.fire();
  }

  public takePendingQuestions(): boolean {
    const isPending: boolean = this.isQuestionPending;
    this.isQuestionPending = false;
    return isPending;
  }

  public takePendingKind(): StudioCreatableKind | undefined {
    const kind: StudioCreatableKind | undefined = this.pendingKind;
    this.pendingKind = undefined;
    return kind;
  }

  public dispose(): void {
    this.createRequests.dispose();
    this.questionRequests.dispose();
  }
}
