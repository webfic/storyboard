import type { StudioDocumentManagers } from '@/presentation/messaging/studioToolResolver';
import * as vscode from 'vscode';

import type { IStoryboardLogger } from '@storyboard/story-host';

import { resolveStoryboardWorkspaceRoot } from '@/infrastructure/vscode/workspace';
import type { ProposalReviewService } from '@/presentation/providers/proposalReviewService';
import {
  createWebviewBridge,
  type StoryboardRpcHandlers,
  type StoryboardWebviewBridge,
} from '@/presentation/messaging/bridge';
import type { StoryboardResponsePayload, StudioInitialData } from '@storyboard/story-rpc';
import type {
  StudioCreatableKind,
  StudioSessionSnapshot,
  StudioTarget,
} from '@storyboard/story-contracts';
import type { StudioChatStage } from '@storyboard/story-app';
import type { CardManager } from '@storyboard/story-app';
import type { InterviewManager } from '@storyboard/story-app';
import type { StudioQuestionDesk } from '@storyboard/story-app';
import {
  type StudioManager,
  type IStudioSessionRepository,
  type IStudioFollowUpRepository,
} from '@storyboard/story-app';
import { StudioToolDiagnostics } from '@/presentation/providers/studioToolDiagnostics';
import { StudioCreateRpc } from '@/presentation/messaging/studioCreateRpcHandlers';
import type { StudioLauncher } from '@/presentation/providers/studioLauncher';
import { StudioChatRpc } from '@/presentation/messaging/studioChatRpcHandlers';
import { StudioFollowUpRpc } from '@/presentation/messaging/studioFollowUpRpcHandlers';
import { StudioProposalRpc } from '@/presentation/messaging/studioProposalRpcHandlers';
import { StudioSessionRpc } from '@/presentation/messaging/studioSessionRpcHandlers';
import { StudioInterviewRpc } from '@/presentation/messaging/studioInterviewRpcHandlers';
import { StudioPendingRpc } from '@/presentation/messaging/studioPendingRpcHandlers';
import { StudioQuestionRpc } from '@/presentation/messaging/studioQuestionRpcHandlers';
import {
  computeStudioTarget,
  resolveActiveStudioFocus,
} from '@/presentation/providers/studioTarget';
import { createWebviewHtml, getWebviewDistRoot } from '@/presentation/providers/webviewHtml';
import { sidebarViewIds } from '@/contributionIds';

export class SidebarStudioProvider implements vscode.WebviewViewProvider, vscode.Disposable {
  private webviewView: vscode.WebviewView | undefined;
  private readonly disposables: vscode.Disposable[] = [];
  private lastTargetKey: string | undefined;
  private isWebviewMounted: boolean = false;

  public constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly sessionRepository: IStudioSessionRepository,
    private readonly studio: Pick<
      StudioManager,
      'chat' | 'context' | 'prepareProposal' | 'applyProposal' | 'create' | 'auditCard'
    >,
    private readonly cards: Pick<
      CardManager,
      'collectProposals' | 'read' | 'readPendingView' | 'applyPending' | 'discardPending'
    >,
    private readonly toolDiagnostics: StudioToolDiagnostics,
    private readonly reviewService: ProposalReviewService,
    private readonly followUpRepository: IStudioFollowUpRepository,
    private readonly documents: StudioDocumentManagers,
    private readonly interviews: Pick<
      InterviewManager,
      'start' | 'next' | 'answer' | 'confirm' | 'finish'
    >,
    private readonly questions: Pick<StudioQuestionDesk, 'list' | 'answer'>,
    private readonly launcher: StudioLauncher,
    private readonly logger: IStoryboardLogger,
  ) {}

  public register(): vscode.Disposable {
    return vscode.Disposable.from(
      vscode.window.registerWebviewViewProvider(sidebarViewIds.studio, this),
      this.launcher.onDidRequestCreate(() => void this.forwardCreateRequest()),
      this.launcher.onDidRequestQuestions(() => void this.forwardQuestionRequest()),
      this,
      this.toolDiagnostics,
    );
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.webviewView = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [getWebviewDistRoot(this.extensionUri)],
    };

    void this.bootstrapWebview(webviewView);
  }

  public dispose(): void {
    for (const disposable of this.disposables.splice(0)) {
      disposable.dispose();
    }
  }

  private async forwardCreateRequest(): Promise<void> {
    if (!this.isWebviewMounted) {
      return;
    }

    const kind: StudioCreatableKind | undefined = this.launcher.takePendingKind();
    if (kind !== undefined) {
      await this.webviewView?.webview.postMessage({
        type: 'event',
        method: 'studio.beginCreate',
        payload: { kind },
      });
    }
  }

  private async forwardQuestionRequest(): Promise<void> {
    if (!this.isWebviewMounted || !this.launcher.takePendingQuestions()) {
      return;
    }

    const target: StudioTarget = await computeStudioTarget(resolveActiveStudioFocus());
    this.lastTargetKey = JSON.stringify(target);
    await this.webviewView?.webview.postMessage({
      type: 'event',
      method: 'studio.openQuestions',
      payload: target,
    });
  }

  private async bootstrapWebview(webviewView: vscode.WebviewView): Promise<void> {
    this.isWebviewMounted = false;
    const target: StudioTarget = await computeStudioTarget(resolveActiveStudioFocus());
    this.lastTargetKey = JSON.stringify(target);

    const root: vscode.Uri | undefined = await resolveStoryboardWorkspaceRoot();
    const session: StudioSessionSnapshot | undefined =
      root && target.entity
        ? await this.sessionRepository.loadLatest(root, target.entity)
        : undefined;

    const initialData: StudioInitialData = { title: 'Studio', target, session };

    webviewView.webview.html = createWebviewHtml(webviewView.webview, {
      extensionUri: this.extensionUri,
      title: 'Studio',
      view: 'studio-sidebar',
      initialData,
    });

    const bridge: StoryboardWebviewBridge = createWebviewBridge(
      webviewView.webview,
      this.createHandlers(),
    );
    this.disposables.push(bridge);

    this.disposables.push(
      vscode.window.onDidChangeActiveTextEditor(() => {
        void this.postTargetChanged();
      }),
      vscode.window.onDidChangeTextEditorSelection((event) => {
        if (event.textEditor === vscode.window.activeTextEditor) {
          void this.postTargetChanged();
        }
      }),
      vscode.window.tabGroups.onDidChangeTabs(() => {
        void this.postTargetChanged();
      }),
      vscode.window.tabGroups.onDidChangeTabGroups(() => {
        void this.postTargetChanged();
      }),
    );
  }

  private createHandlers(): StoryboardRpcHandlers {
    return {
      'studio.stage': async (): Promise<StoryboardResponsePayload<'studio.stage'>> => {
        const root: vscode.Uri | undefined = await resolveStoryboardWorkspaceRoot();

        if (!root) {
          return {};
        }

        const target: StudioTarget = await computeStudioTarget(resolveActiveStudioFocus());
        return {
          stage: await this.studio.context.readStage(root, target),
        };
      },
      ...new StudioChatRpc({
        studio: this.studio,
        cards: this.cards,
        logger: this.logger,
        toolDiagnostics: this.toolDiagnostics,
        documents: this.documents,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
        getTarget: () => computeStudioTarget(resolveActiveStudioFocus()),
        postProgress: (stage) => this.postChatProgress(stage),
      }).handlers(),
      ...new StudioCreateRpc({
        studio: this.studio,
        launcher: this.launcher,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
        onWebviewMounted: (): void => {
          this.isWebviewMounted = true;
        },
      }).handlers(),
      ...new StudioProposalRpc({
        reviewService: this.reviewService,
        studio: this.studio,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
      }).handlers(),
      ...new StudioFollowUpRpc({
        repository: this.followUpRepository,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
      }).handlers(),
      ...new StudioSessionRpc({
        repository: this.sessionRepository,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
      }).handlers(),
      ...new StudioPendingRpc({
        cards: this.cards,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
      }).handlers(),
      ...new StudioInterviewRpc({
        interviews: this.interviews,
        cards: this.cards,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
      }).handlers(),
      ...new StudioQuestionRpc({
        questions: this.questions,
        getProjectRoot: () => resolveStoryboardWorkspaceRoot(),
      }).handlers(),
    };
  }

  private postChatProgress(stage: StudioChatStage | 'idle'): void {
    void this.webviewView?.webview.postMessage({
      type: 'event',
      method: 'studio.chat.progress',
      payload: { stage },
    });
  }

  private async postTargetChanged(): Promise<void> {
    const target: StudioTarget = await computeStudioTarget(resolveActiveStudioFocus());
    const key: string = JSON.stringify(target);

    if (key === this.lastTargetKey) {
      return;
    }

    this.lastTargetKey = key;

    await this.webviewView?.webview.postMessage({
      type: 'event',
      method: 'studio.targetChanged',
      payload: target,
    });
  }
}
