import * as vscode from 'vscode';

import type { StudioManager } from '@storyboard/story-app';
import type { StudioCreateResult, StudioEditResult } from '@storyboard/story-app';
import { backgroundCardPath, characterCardPath, sceneCardPath } from '@storyboard/story-model';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';
import type { StudioCreatableKind } from '@storyboard/story-contracts';
import type { StoryUri } from '@storyboard/story-format';
import type { StoryboardRpcHandlers } from '@/presentation/messaging/bridge';
import type { StudioLauncher } from '@/presentation/providers/studioLauncher';
import { cardEditorViewType } from '@/contributionIds';

export interface StudioCreateRpcDependencies {
  readonly studio: Pick<StudioManager, 'create'>;
  readonly launcher: Pick<StudioLauncher, 'takePendingKind' | 'takePendingQuestions'>;
  readonly getProjectRoot: () => Promise<vscode.Uri | undefined>;
  readonly onWebviewMounted: () => void;
}

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';

const createdLabels: Readonly<Record<StudioCreatableKind, string>> = {
  character: '인물',
  background: '배경',
  scene: '씬',
};

function cardUriOf(root: vscode.Uri, kind: StudioCreatableKind, key: string): StoryUri {
  if (kind === 'scene') {
    return sceneCardPath(root, key);
  }

  return kind === 'character' ? characterCardPath(root, key) : backgroundCardPath(root, key);
}

function describeFill(edit: StudioEditResult): string {
  if (!edit.ok) {
    return `설명을 채우지 못했어요: ${edit.message}`;
  }

  return edit.kind === 'replied' ? edit.message : edit.summary;
}

export class StudioCreateRpc {
  public constructor(private readonly deps: StudioCreateRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'studio.create': this.create,
      'studio.create.pending': this.takePending,
    };
  }

  private readonly takePending = async (): Promise<
    StoryboardResponsePayload<'studio.create.pending'>
  > => {
    this.deps.onWebviewMounted();
    const kind: StudioCreatableKind | undefined = this.deps.launcher.takePendingKind();
    if (kind !== undefined) {
      return { kind };
    }

    return this.deps.launcher.takePendingQuestions() ? { openQuestions: true } : {};
  };

  private readonly create = async (
    payload: StoryboardRequestPayload<'studio.create'>,
  ): Promise<StoryboardResponsePayload<'studio.create'>> => {
    const root: vscode.Uri | undefined = await this.deps.getProjectRoot();
    if (!root) {
      return { ok: false, message: missingProjectMessage };
    }

    const created: StudioCreateResult = await this.deps.studio.create({
      workspaceRoot: root,
      ...(payload.kind === undefined ? {} : { kind: payload.kind }),
      description: payload.description,
      shouldPropose: false,
    });
    if (!created.ok) {
      return { ok: false, message: created.message };
    }

    await vscode.commands.executeCommand(
      'vscode.openWith',
      cardUriOf(root, created.elementKind, created.key) as vscode.Uri,
      cardEditorViewType,
    );
    return { ok: true, message: this.describeCreated(created) };
  };

  private describeCreated(created: Extract<StudioCreateResult, { readonly ok: true }>): string {
    return `${createdLabels[created.elementKind]} ${created.key} 를 만들었어요. ${describeFill(created.edit)}`.trim();
  }
}
