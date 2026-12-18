import type { ChronologyBoardMaker, StudioQuestionDesk } from '@storyboard/story-app';
import type { ChronologyPanelInitialData } from '@storyboard/story-rpc';
import type { DisposableHandle } from '@storyboard/story-contracts';
import { STORYBOARD_GLOBS, STORYBOARD_RELATIVE_PATHS } from '@storyboard/story-format';
import * as vscode from 'vscode';

import { resolveStoryboardWorkspaceRoot } from '@/infrastructure/vscode/workspace';
import { createWebviewBridge } from '@/presentation/messaging/bridge';
import { ChronologyBoardRpc } from '@/presentation/messaging/chronologyBoardRpcHandlers';
import { StudioQuestionRpc } from '@/presentation/messaging/studioQuestionRpcHandlers';
import { createWebviewHtml, getWebviewDistRoot } from '@/presentation/providers/webviewHtml';

const panelViewType: string = 'storyboard.chronology';
const panelTitle: string = '연대기';

export interface ChronologyPanelDependencies {
  readonly board: Pick<ChronologyBoardMaker, 'make'>;
  readonly questions: Pick<StudioQuestionDesk, 'list' | 'answer'>;
}

export interface IChronologyPanel extends vscode.Disposable {
  reveal(extensionUri: vscode.Uri): void;
}

const watchedPatterns: readonly string[] = [
  STORYBOARD_RELATIVE_PATHS.chronology,
  STORYBOARD_RELATIVE_PATHS.chronologyProposals,
  STORYBOARD_GLOBS.sceneBundleFiles,
  STORYBOARD_GLOBS.characterBundleFiles,
  STORYBOARD_GLOBS.backgroundBundleFiles,
];

export class ChronologyPanelProvider implements IChronologyPanel {
  private panel: vscode.WebviewPanel | undefined;
  private bridge: DisposableHandle | undefined;
  private watchers: vscode.Disposable | undefined;

  public constructor(private readonly dependencies: ChronologyPanelDependencies) {}

  public reveal(extensionUri: vscode.Uri): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Active);
      void this.notifyChanged();
      return;
    }

    void this.open(extensionUri);
  }

  public dispose(): void {
    this.panel?.dispose();
    this.clearPanelResources();
  }

  private async open(extensionUri: vscode.Uri): Promise<void> {
    const storyboardRoot: vscode.Uri | undefined = await resolveStoryboardWorkspaceRoot();
    const initialData: ChronologyPanelInitialData = {
      title: panelTitle,
      isStoryboardProject: storyboardRoot !== undefined,
    };
    const panel: vscode.WebviewPanel = vscode.window.createWebviewPanel(
      panelViewType,
      panelTitle,
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [getWebviewDistRoot(extensionUri)],
      },
    );

    this.panel = panel;
    panel.webview.html = createWebviewHtml(panel.webview, {
      extensionUri,
      title: panelTitle,
      view: 'chronology',
      initialData,
    });

    const getProjectRoot = (): Promise<vscode.Uri | undefined> => resolveStoryboardWorkspaceRoot();
    this.bridge = createWebviewBridge(panel.webview, {
      ...new ChronologyBoardRpc({ board: this.dependencies.board, getProjectRoot }).handlers(),
      ...new StudioQuestionRpc({
        questions: this.dependencies.questions,
        getProjectRoot,
      }).handlers(),
    });

    if (storyboardRoot) {
      this.watchers = this.watch(storyboardRoot);
    }

    panel.onDidDispose(() => this.clearPanelResources());
  }

  private watch(storyboardRoot: vscode.Uri): vscode.Disposable {
    const scheduleRefresh = (): void => {
      void this.notifyChanged();
    };
    return vscode.Disposable.from(
      ...watchedPatterns.flatMap((pattern) => {
        const watcher: vscode.FileSystemWatcher = vscode.workspace.createFileSystemWatcher(
          new vscode.RelativePattern(storyboardRoot, pattern),
        );
        return [
          watcher,
          watcher.onDidCreate(scheduleRefresh),
          watcher.onDidChange(scheduleRefresh),
          watcher.onDidDelete(scheduleRefresh),
        ];
      }),
    );
  }

  private async notifyChanged(): Promise<void> {
    await this.panel?.webview.postMessage({
      type: 'event',
      method: 'chronology.changed',
      payload: {},
    });
  }

  private clearPanelResources(): void {
    this.bridge?.dispose();
    this.bridge = undefined;
    this.watchers?.dispose();
    this.watchers = undefined;
    this.panel = undefined;
  }
}
