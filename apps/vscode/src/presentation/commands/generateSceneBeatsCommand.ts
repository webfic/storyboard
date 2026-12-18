import { storyboardCommandIds } from '@/contributionIds';
import type { IExtensionCommand } from '@/presentation/commands/extensionCommand';
import * as vscode from 'vscode';

import type { DraftManager, SceneManager, SceneQuestionLookup } from '@storyboard/story-app';
import { isDirectSceneCardFile, resolveSceneBundleStem } from '@storyboard/story-model';
import type { StudioLauncher } from '@/presentation/providers/studioLauncher';
import { showStoryboardFailure } from '@/presentation/notifications/showStoryboardFailure';
import { storyboardMessages } from '@/presentation/notifications/storyboardMessages';
import type { GenerateSceneBeatsRequest, GenerateSceneBeatsResult } from '@storyboard/story-app';
import { resolveSceneUriFromInvocation } from '@/presentation/commands/sceneInvocation';

export interface GenerateSceneBeatsCommandDependencies {
  readonly drafts: Pick<DraftManager, 'generateBeats'>;
  readonly scenes: Pick<SceneManager, 'questions'>;
  readonly launcher: Pick<StudioLauncher, 'requestQuestions'>;
}

const openQuestionsAction: string = '질문 열기';
const plotAnywayAction: string = '그냥 만들기';

export class GenerateSceneBeatsCommand implements IExtensionCommand {
  public readonly id: string = storyboardCommandIds.sceneBeats;

  public constructor(private readonly dependencies: GenerateSceneBeatsCommandDependencies) {}

  public run(invokedUri?: vscode.Uri): Thenable<void> {
    return vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Storyboard 씬 비트 전개' },
      () => this.generateBeats(invokedUri),
    );
  }

  private async generateBeats(invokedUri: vscode.Uri | undefined): Promise<void> {
    const sceneUri: vscode.Uri | undefined = resolveSceneUriFromInvocation(invokedUri);
    const workspaceFolder: vscode.WorkspaceFolder | undefined =
      sceneUri && vscode.workspace.getWorkspaceFolder(sceneUri);

    if (!sceneUri || !workspaceFolder || !isDirectSceneCardFile(sceneUri, workspaceFolder)) {
      await vscode.window.showErrorMessage(storyboardMessages.missingSceneUri);
      return;
    }

    if (await this.opensQuestionsFirst(sceneUri, workspaceFolder)) {
      return;
    }

    const fileName: string = sceneUri.path.split('/').pop() ?? '';
    const request: GenerateSceneBeatsRequest = {
      workspaceRoot: workspaceFolder.uri,
      sceneUri,
      fileName,
    };
    const kept: GenerateSceneBeatsResult = await this.dependencies.drafts.generateBeats(request);
    if (!kept.ok) {
      void showStoryboardFailure(kept.message);
      return;
    }

    if (kept.kind === 'proposed') {
      void vscode.window.showInformationMessage(`비트 ${kept.beats.length}개를 카드에 썼습니다.`);
      return;
    }

    const overwriteLabel: string = '다시 뽑기';
    const choice: string | undefined = await vscode.window.showWarningMessage(
      `이미 비트 ${kept.beats.length}개가 있습니다. 다시 뽑아 덮어쓸까요?`,
      { modal: true },
      overwriteLabel,
    );
    if (choice !== overwriteLabel) {
      return;
    }

    const forced: GenerateSceneBeatsResult = await this.dependencies.drafts.generateBeats({
      ...request,
      force: true,
    });
    if (!forced.ok) {
      void showStoryboardFailure(forced.message);
      return;
    }
    void vscode.window.showInformationMessage(`비트 ${forced.beats.length}개를 다시 썼습니다.`);
  }

  private async opensQuestionsFirst(
    sceneUri: vscode.Uri,
    workspaceFolder: vscode.WorkspaceFolder,
  ): Promise<boolean> {
    const stem: string | undefined = resolveSceneBundleStem(sceneUri, workspaceFolder);
    const opened: SceneQuestionLookup | undefined =
      stem === undefined
        ? undefined
        : await this.dependencies.scenes.questions.open(workspaceFolder.uri, stem);
    if (opened === undefined || !opened.ok || opened.view.questions.length === 0) {
      return false;
    }

    const choice: string | undefined = await vscode.window.showInformationMessage(
      '씬이 시작하는 때와 정해진 약속을 먼저 정하면 비트에 들어갑니다.',
      {
        modal: true,
        detail: `답하지 않은 질문: ${opened.view.questions.map(({ question }) => question).join(' / ')}`,
      },
      openQuestionsAction,
      plotAnywayAction,
    );
    if (choice === openQuestionsAction) {
      await vscode.commands.executeCommand('vscode.open', sceneUri);
      await this.dependencies.launcher.requestQuestions();
    }
    return choice !== plotAnywayAction;
  }
}
