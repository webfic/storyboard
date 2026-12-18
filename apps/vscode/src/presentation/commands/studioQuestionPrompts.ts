import * as vscode from 'vscode';

import type { DraftManager, OpenConfirmation } from '@storyboard/story-app';
import { draftPath } from '@storyboard/story-model';
import type { StudioLauncher } from '@/presentation/providers/studioLauncher';
import { resolveStoryboardWorkspaceRoot, uriExists } from '@/infrastructure/vscode/workspace';

export interface StudioQuestionPromptDependencies {
  readonly confirmations: Pick<
    DraftManager['confirmations'],
    'openFor' | 'openBeforeStem' | 'listOpen'
  >;
  readonly launcher: Pick<StudioLauncher, 'requestQuestions'>;
}

const openQuestionsAction: string = '질문 열기';

export function sceneStemOf(sceneUri: vscode.Uri): string {
  return (sceneUri.path.split('/').pop() ?? '').replace(/\.card$/, '');
}

async function openScene(workspaceRoot: vscode.Uri, stem: string): Promise<void> {
  const draftUri: vscode.Uri = draftPath(workspaceRoot, stem) as vscode.Uri;
  if (await uriExists(draftUri)) {
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(draftUri));
  }
}

function describeOpen(open: readonly OpenConfirmation[]): string {
  return open.map(({ stem, open: count }) => `${stem} ${count}개`).join(', ');
}

export async function openQuestionsAfterDraft(
  dependencies: StudioQuestionPromptDependencies,
  sceneUri: vscode.Uri,
): Promise<void> {
  const workspaceRoot: vscode.Uri | undefined = await resolveStoryboardWorkspaceRoot();
  const count: number =
    workspaceRoot === undefined
      ? 0
      : await dependencies.confirmations.openFor(workspaceRoot, sceneStemOf(sceneUri));
  if (count === 0) {
    return;
  }

  void vscode.window.showInformationMessage(
    `초고가 새로 정한 것 ${count}개를 스튜디오에서 확인해 주세요. 답하기 전에는 다음 씬을 쓰지 않습니다.`,
  );
  await dependencies.launcher.requestQuestions();
}

async function offerQuestions(
  dependencies: StudioQuestionPromptDependencies,
  workspaceRoot: vscode.Uri,
  open: readonly OpenConfirmation[],
  lead: string,
): Promise<boolean> {
  const first: OpenConfirmation | undefined = open[0];
  if (first === undefined) {
    return false;
  }

  const choice: string | undefined = await vscode.window.showWarningMessage(
    `${lead} 답하지 않은 확인: ${describeOpen(open)}. 스튜디오의 «질문»에서 답하면 이어서 쓸 수 있습니다.`,
    openQuestionsAction,
  );
  if (choice === openQuestionsAction) {
    await openScene(workspaceRoot, first.stem);
    await dependencies.launcher.requestQuestions();
  }
  return true;
}

export async function offerHeldQuestions(
  dependencies: StudioQuestionPromptDependencies,
  sceneUri: vscode.Uri,
): Promise<void> {
  const workspaceRoot: vscode.Uri | undefined = await resolveStoryboardWorkspaceRoot();
  if (workspaceRoot === undefined) {
    return;
  }

  const open: readonly OpenConfirmation[] = await dependencies.confirmations.openBeforeStem(
    workspaceRoot,
    sceneStemOf(sceneUri),
  );
  await offerQuestions(
    dependencies,
    workspaceRoot,
    open,
    '앞 씬의 초고가 정한 것을 확인하기 전이라 이 씬을 쓰지 않았습니다.',
  );
}

export async function offerOpenQuestions(
  dependencies: StudioQuestionPromptDependencies,
  lead: string,
): Promise<boolean> {
  const workspaceRoot: vscode.Uri | undefined = await resolveStoryboardWorkspaceRoot();
  if (workspaceRoot === undefined) {
    return false;
  }

  return await offerQuestions(
    dependencies,
    workspaceRoot,
    await dependencies.confirmations.listOpen(workspaceRoot),
    lead,
  );
}
