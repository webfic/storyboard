import * as vscode from 'vscode';

import type { ChronologyBoardMaker, ChronologyBoardResult } from '@storyboard/story-app';
import type { StoryboardRequestPayload, StoryboardResponsePayload } from '@storyboard/story-rpc';
import { cardEditorViewType } from '@/contributionIds';
import type { StoryboardRpcHandlers } from '@/presentation/messaging/bridge';

export interface ChronologyBoardRpcDependencies {
  readonly board: Pick<ChronologyBoardMaker, 'make'>;
  readonly getProjectRoot: () => Promise<vscode.Uri | undefined>;
}

const missingProjectMessage: string = 'Storyboard 프로젝트를 먼저 열어 주세요.';
const cardFileSuffix: string = '/card.yaml';

export class ChronologyBoardRpc {
  public constructor(private readonly deps: ChronologyBoardRpcDependencies) {}

  public handlers(): StoryboardRpcHandlers {
    return {
      'chronology.board': this.board,
      'chronology.open': this.open,
    };
  }

  private readonly board = async (): Promise<StoryboardResponsePayload<'chronology.board'>> => {
    const root: vscode.Uri | undefined = await this.deps.getProjectRoot();
    if (!root) {
      return { ok: false, message: missingProjectMessage };
    }

    const made: ChronologyBoardResult = await this.deps.board.make(root);
    return made.ok ? { ok: true, board: made.board } : { ok: false, message: made.message };
  };

  private readonly open = async (
    payload: StoryboardRequestPayload<'chronology.open'>,
  ): Promise<StoryboardResponsePayload<'chronology.open'>> => {
    const root: vscode.Uri | undefined = await this.deps.getProjectRoot();
    if (!root) {
      return { ok: false, message: missingProjectMessage };
    }

    const uri: vscode.Uri = vscode.Uri.joinPath(root, ...payload.path.split('/'));
    if (payload.path.endsWith(cardFileSuffix)) {
      await vscode.commands.executeCommand('vscode.openWith', uri, cardEditorViewType);
    } else {
      await vscode.commands.executeCommand('vscode.open', uri);
    }
    return { ok: true };
  };
}
